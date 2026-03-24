import { Decimal } from "@prisma/client/runtime/library";
import { v4 as uuidv4 } from "uuid";
import { BadRequestError, NotFoundError } from "@/middleware/appError.js";
import { serviceMessages } from "@/utils/service-translation-helper.js";
import { translateError } from "@/utils/translate.js";
import prisma from "../../../prismaClient.js";
import {
  CoverageCategory,
  CreditTransactionType,
  InvoiceStatus,
  InvoiceType,
  Prisma,
} from "@prisma/client";
import { calculateBenefactorCoverage } from "./studentBenefactorConfigService.js";
import { clearBookingRestrictionService } from "./paymentReminderService.js";
import {
  createGutschriftForRefund,
  generateAndStoreGutschriftPDF,
  formatGermanDate,
} from "./gutschriftService.js";
import { sendGutschriftEmailService } from "./studentEmailService.js";
import { sendPushNotification, notificationTemplates } from "../../push-notification-service.js";
import { createRefundNotification, formatGermanAmount } from "../../payment-notification-helper.js";
import { getCompanySettings } from "./companySettings.js";
import { logger } from "@/utils/logger.js";
import {
  createLedgerEntry,
  LedgerEntryType,
  LedgerReferenceType,
  syncStudentFinancials,
  syncBenefactorFinancials,
} from "./reconciliation/index.js";
import { calculateTax, getTaxConfig, DEFAULT_TAX_RATE } from "@/utils/tax-utils.js";

/**
 * Payment Service
 * Core service for handling credit transactions, invoice payments, and balance management
 */

const DEFAULT_CREDIT_LIMIT = new Decimal(500); // Default credit limit if not set on student
const DEFAULT_BENEFACTOR_CREDIT_LIMIT = new Decimal(2000); // Default credit limit if not set on benefactor
const TAX_RATE = DEFAULT_TAX_RATE; // Re-export for backward compatibility (cashPaymentService imports this)

const transactionInclude: Prisma.CreditTransactionInclude = {
  student: true,
  invoice: true,
  benefactor: true,
  CreditTransaction: true,
  other_CreditTransaction: true,
};

const invoiceInclude: Prisma.TrainingInvoiceInclude = {
  student: true,
  invoice_line_items: true,
  credit_transactions: true,
  payment_reminders: true,
};

/**
 * Generate a unique German-compliant invoice number
 * Format: RE-2025-00001 (Rechnung), GS-2025-00001 (Gutschrift), KA-2025-00001 (Kontoauszug)
 *
 * @param invoiceType - Type of invoice (SERVICE, CREDIT_NOTE, STATEMENT, etc.)
 * @param tx - Optional Prisma transaction client
 * @returns Invoice number components: { prefix, year, sequence, formatted }
 */
async function generateInvoiceNumber(
  invoiceType: InvoiceType,
  tx: Prisma.TransactionClient = prisma
): Promise<{ prefix: string; year: number; sequence: number; formatted: string }> {
  // Map invoice types to German prefixes
  const prefixMap: Record<InvoiceType, string> = {
    SERVICE: "RE", // Rechnung (Invoice)
    ADVANCE_PAYMENT: "RE", // Also Rechnung
    CREDIT_NOTE: "GS", // Gutschrift (Credit Note)
    STATEMENT: "KA", // Kontoauszug (Statement)
    REGISTRATION: "RE", // Anmelderechnung (Registration Invoice)
    RECEIPT: "QU", // Quittung (Receipt)
  };

  const prefix = prefixMap[invoiceType];
  const year = new Date().getFullYear();

  // Get the maximum sequence for this prefix and year
  const lastInvoice = await tx.trainingInvoice.findFirst({
    where: {
      invoice_prefix: prefix,
      invoice_year: year,
    },
    orderBy: {
      invoice_sequence: "desc",
    },
    select: {
      invoice_sequence: true,
    },
  });

  const sequence = (lastInvoice?.invoice_sequence ?? 0) + 1;
  const formatted = `${prefix}-${year}-${sequence.toString().padStart(5, "0")}`;

  return { prefix, year, sequence, formatted };
}

/**
 * Get student's current credit balance
 * Note: Uses "balance" field from Student model
 */
async function getStudentBalanceService(studentId: string): Promise<Decimal> {
  const student = await prisma.student.findUnique({
    where: { id: studentId },
    select: { balance: true },
  });
  if (!student) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Student"));
  }
  return student.balance ?? new Decimal(0);
}

/**
 * Check if student can make a booking (not over credit limit)
 * Uses the student's individual credit_limit if set, otherwise uses DEFAULT_CREDIT_LIMIT
 */
async function canStudentBookService(
  studentId: string,
  language: string = "en"
): Promise<BookingEligibility> {
  const student = await prisma.student.findUnique({
    where: { id: studentId },
    select: {
      balance: true,
      booking_restricted: true,
      restriction_reason: true,
      credit_limit: true,
    },
  });

  if (!student) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Student"));
  }

  if (student.booking_restricted) {
    return {
      canBook: false,
      reason: student.restriction_reason || translateError("booking.restricted", language),
      balance: student.balance ?? new Decimal(0),
    };
  }

  const balance = student.balance ?? new Decimal(0);
  // Use student's individual credit limit if set, otherwise use default
  const creditLimit = student.credit_limit ?? DEFAULT_CREDIT_LIMIT;
  const isOverLimit = balance.lessThan(creditLimit.negated());
  if (isOverLimit) {
    return {
      canBook: false,
      reason: translateError("booking.credit_limit_exceeded", language, {
        balance: balance.toFixed(2),
        limit: creditLimit.toFixed(2),
      }),
      balance,
    };
  }

  return {
    canBook: true,
    balance,
  };
}

/**
 * Create a credit top-up (payment received)
 */
async function createTopUpService(data: TopUpInput) {
  const student = await prisma.student.findUnique({ where: { id: data.student_id } });
  if (!student) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Student"));
  }

  const amount = new Decimal(data.amount);
  if (amount.lessThanOrEqualTo(0)) {
    throw new BadRequestError("Top-up amount must be positive");
  }

  const result = await prisma.$transaction(async tx => {
    // Create the credit transaction
    const transaction = await tx.creditTransaction.create({
      data: {
        student: { connect: { id: data.student_id } },
        type: "TOP_UP",
        amount: amount,
        description: data.description || "Credit top-up",
        gateway_reference: data.gateway_reference,
        gateway_provider: data.gateway_provider,
        date: new Date(),
      },
      include: transactionInclude,
    });

    // Auto-apply to oldest unpaid invoices (FIFO)
    if (data.auto_apply_to_invoices !== false) {
      await autoApplyTopUpToInvoices(tx, data.student_id, amount);
    }

    // Sync student financials (balance, paid, to_pay) from first principles
    await syncStudentFinancials(data.student_id, tx);

    // Update last transaction timestamp
    await tx.student.update({
      where: { id: data.student_id },
      data: { last_transaction_at: new Date() },
    });

    return transaction;
  });

  // Check if booking restriction can be cleared
  await clearBookingRestrictionService(data.student_id);

  return result;
}

/**
 * Auto-apply a top-up to oldest unpaid invoices using FIFO
 * Creates linked invoice payment transactions so refunds can properly cascade
 */
async function autoApplyTopUpToInvoices(
  tx: Prisma.TransactionClient,
  studentId: string,
  amount: Decimal
): Promise<InvoicePaymentResult[]> {
  let remainingAmount = amount;
  const paymentsApplied: InvoicePaymentResult[] = [];

  const unpaidInvoices = await tx.trainingInvoice.findMany({
    where: {
      student_id: studentId,
      balance_due: { gt: new Decimal(0) },
    },
    orderBy: { issue_date: "asc" }, // FIFO - oldest first
  });

  for (const invoice of unpaidInvoices) {
    if (remainingAmount.isZero() || remainingAmount.isNegative()) {
      break;
    }
    if (!invoice.balance_due) {
      continue;
    }

    const paymentAmount = Decimal.min(remainingAmount, invoice.balance_due);
    const newAmountPaid = (invoice.amount_paid ?? new Decimal(0)).plus(paymentAmount);
    const newBalanceDue = invoice.balance_due.minus(paymentAmount);
    const isPaid = newBalanceDue.isZero();

    // Create a linked invoice payment transaction
    // This allows refunds to properly cascade back to the invoice
    const invoicePaymentTransaction = await tx.creditTransaction.create({
      data: {
        student: { connect: { id: studentId } },
        invoice: { connect: { id: invoice.id } },
        type: "DEDUCTION", // Using balance to pay invoice (reduces available credit)
        amount: paymentAmount.negated(), // Negative because it's using up credit
        description: `Auto-applied payment to Invoice #${invoice.invoice_number}`,
        date: new Date(),
      },
    });

    // Update the invoice
    await tx.trainingInvoice.update({
      where: { id: invoice.id },
      data: {
        amount_paid: newAmountPaid,
        balance_due: newBalanceDue,
        status: isPaid ? "PAID" : "OVERDUE", // If not paid, keep as overdue
        paid_at: isPaid ? new Date() : undefined,
      },
    });

    paymentsApplied.push({
      invoiceId: invoice.id,
      invoiceNumber: invoice.invoice_number,
      amountApplied: paymentAmount,
      transactionId: invoicePaymentTransaction.id,
      invoiceFullyPaid: isPaid,
    });

    remainingAmount = remainingAmount.minus(paymentAmount);
  }

  return paymentsApplied;
}

/**
 * Result of auto-applying a top-up to invoices
 */
type InvoicePaymentResult = {
  invoiceId: string;
  invoiceNumber: number;
  amountApplied: Decimal;
  transactionId: string;
  invoiceFullyPaid: boolean;
};

/**
 * Create a deduction (charge for service)
 * Syncs financials for both the student and any benefactors covering the charge
 */
async function createDeductionService(data: DeductionInput) {
  const student = await prisma.student.findUnique({ where: { id: data.student_id } });
  if (!student) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Student"));
  }

  const amount = new Decimal(data.amount);
  if (amount.lessThanOrEqualTo(0)) {
    throw new BadRequestError("Deduction amount must be positive");
  }

  // Check if benefactors should cover this charge
  let benefactorCoverage: Awaited<ReturnType<typeof calculateBenefactorCoverage>> = [];
  if (data.check_benefactor_coverage) {
    benefactorCoverage = await calculateBenefactorCoverage(data.student_id, amount, data.category);
  }

  const totalBenefactorCoverage = benefactorCoverage.reduce(
    (sum, c) => sum.plus(c.amount),
    new Decimal(0)
  );
  const studentAmount = amount.minus(totalBenefactorCoverage);

  const result = await prisma.$transaction(async tx => {
    // Create main deduction transaction for student portion
    const transaction = await tx.creditTransaction.create({
      data: {
        student: { connect: { id: data.student_id } },
        ...(data.invoice_id && { invoice: { connect: { id: data.invoice_id } } }),
        type: "DEDUCTION",
        amount: studentAmount.negated(), // Stored as negative
        description: data.description || "Service charge",
        date: new Date(),
      },
      include: transactionInclude,
    });

    // Create benefactor transactions if applicable
    for (const coverage of benefactorCoverage) {
      await tx.creditTransaction.create({
        data: {
          student: { connect: { id: data.student_id } },
          benefactor: { connect: { id: coverage.benefactorId } },
          ...(data.invoice_id && { invoice: { connect: { id: data.invoice_id } } }),
          type: "DEDUCTION",
          amount: coverage.amount.negated(),
          description: `${data.description || "Service charge"} (covered by ${coverage.benefactorName})`,
          date: new Date(),
        },
      });
    }

    // Sync student financials (balance, paid, to_pay) from first principles
    await syncStudentFinancials(data.student_id, tx);

    // Update last transaction timestamp for student
    await tx.student.update({
      where: { id: data.student_id },
      data: { last_transaction_at: new Date() },
    });

    // Sync benefactor financials for each benefactor that covered part of the charge
    const uniqueBenefactorIds = [...new Set(benefactorCoverage.map(c => c.benefactorId))];
    for (const benefactorId of uniqueBenefactorIds) {
      await syncBenefactorFinancials(benefactorId, tx);

      // Update last transaction timestamp for benefactor
      await tx.benefactor.update({
        where: { id: benefactorId },
        data: { last_transaction_at: new Date() },
      });
    }

    return transaction;
  });

  return result;
}

/**
 * Create a refund for a previous transaction
 */
async function createRefundService(data: RefundInput) {
  const originalTransaction = await prisma.creditTransaction.findUnique({
    where: { id: data.original_transaction_id },
    include: { student: true, other_CreditTransaction: true },
  });

  if (!originalTransaction) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Transaction"));
  }

  // Check if already fully refunded
  const alreadyRefunded = originalTransaction.other_CreditTransaction.reduce(
    (sum, t) => sum.plus(t.amount.abs()),
    new Decimal(0)
  );
  const remainingToRefund = originalTransaction.amount.abs().minus(alreadyRefunded);

  if (remainingToRefund.isZero()) {
    throw new BadRequestError("Transaction has already been fully refunded");
  }

  const refundAmount = data.amount ? new Decimal(data.amount) : remainingToRefund;

  if (refundAmount.greaterThan(remainingToRefund)) {
    throw new BadRequestError("Refund amount exceeds remaining refundable amount");
  }

  const result = await prisma.$transaction(async tx => {
    // Determine how refund affects balance based on original transaction type
    // TOP_UP: original increased balance, so refund should DECREASE it
    // DEDUCTION: original decreased balance, so refund should INCREASE it
    // ADJUSTMENT: could be either, check sign of original amount
    // REFUND: shouldn't refund a refund, but if we do, reverse its effect
    const originalWasCredit = originalTransaction.amount.isPositive();

    // If original was positive (added to balance), refund removes from balance
    // If original was negative (subtracted from balance), refund adds to balance
    const balanceChange = originalWasCredit
      ? refundAmount.negated() // TOP_UP refund: decrease balance
      : refundAmount; // DEDUCTION refund: increase balance

    // Create refund transaction
    const refundTransaction = await tx.creditTransaction.create({
      data: {
        student: originalTransaction.student_id
          ? { connect: { id: originalTransaction.student_id } }
          : undefined,
        ...(originalTransaction.invoice_id && {
          invoice: { connect: { id: originalTransaction.invoice_id } },
        }),
        type: "REFUND",
        amount: balanceChange, // Store with correct sign for ledger
        description: data.reason || "Rückerstattung",
        refund_reason: data.reason,
        CreditTransaction: { connect: { id: data.original_transaction_id } },
        gateway_provider: data.gateway_provider,
        gateway_reference: data.gateway_reference,
        date: new Date(),
      },
      include: transactionInclude,
    });

    // Sync student financials from first principles after refund
    if (originalTransaction.student_id) {
      await syncStudentFinancials(originalTransaction.student_id, tx);

      // Update last transaction timestamp
      await tx.student.update({
        where: { id: originalTransaction.student_id },
        data: { last_transaction_at: new Date() },
      });
    }

    // Update invoice if linked and original was a payment toward the invoice
    // Only invoice payments (DEDUCTION with negative amount linked to invoice) should affect invoice
    if (originalTransaction.invoice_id && originalTransaction.amount.isNegative()) {
      const invoice = await tx.trainingInvoice.findUnique({
        where: { id: originalTransaction.invoice_id },
      });
      if (invoice && invoice.amount_paid) {
        const newAmountPaid = invoice.amount_paid.minus(refundAmount);
        const newBalanceDue = (invoice.balance_due ?? new Decimal(0)).plus(refundAmount);

        await tx.trainingInvoice.update({
          where: { id: originalTransaction.invoice_id },
          data: {
            amount_paid: newAmountPaid.lessThan(0) ? new Decimal(0) : newAmountPaid,
            balance_due: newBalanceDue,
            status: newBalanceDue.greaterThan(0) ? "SENT" : "PAID",
            paid_at: newBalanceDue.greaterThan(0) ? null : invoice.paid_at,
          },
        });
      }
    }

    return refundTransaction;
  });

  // Generate Gutschrift (Credit Note) document for the refund
  // This is done outside the transaction to avoid blocking and potential PDF generation failures
  let gutschriftId: string | null = null;
  let pdfBuffer: Buffer | null = null;

  try {
    gutschriftId = await createGutschriftForRefund(
      result.id,
      {
        id: originalTransaction.id,
        type: originalTransaction.type as CreditTransactionType,
        amount: originalTransaction.amount,
        description: originalTransaction.description,
        date: originalTransaction.date,
        student_id: originalTransaction.student_id,
      },
      refundAmount,
      data.reason
    );

    // Generate and store PDF, capture buffer for email
    pdfBuffer = await generateAndStoreGutschriftPDF(gutschriftId);
  } catch (err) {
    // Log error but don't fail the refund - the transaction is already complete
    logger.error(
      "Failed to create Gutschrift document for refund:",
      err instanceof Error ? err : { error: err }
    );
  }

  // Send notifications (email, push, in-app) - fire and forget to not block response
  if (originalTransaction.student_id && gutschriftId) {
    sendRefundNotifications({
      studentId: originalTransaction.student_id,
      gutschriftId,
      refundAmount,
      reason: data.reason || "Rückerstattung",
      pdfBuffer,
    }).catch(error => {
      logger.error(
        "Failed to send refund notifications:",
        error instanceof Error ? error : { error }
      );
    });
  }

  return result;
}

/**
 * Send all notifications for a refund (email, push, in-app)
 * This is a fire-and-forget operation - errors are logged but don't block the main flow
 */
async function sendRefundNotifications(params: {
  studentId: string;
  gutschriftId: string;
  refundAmount: Decimal;
  reason: string;
  pdfBuffer: Buffer | null;
}): Promise<void> {
  const { studentId, gutschriftId, refundAmount, reason, pdfBuffer } = params;

  // Get student info and account
  const student = await prisma.student.findUnique({
    where: { id: studentId },
    select: {
      first_name: true,
      email: true,
      balance: true,
    },
  });

  if (!student) {
    logger.warn("Cannot send refund notifications: student not found");
    return;
  }

  // Look up account by entity_type and entity_id
  const account = await prisma.account.findFirst({
    where: {
      entity_type: "STUDENT",
      entity_id: studentId,
      is_active: true,
    },
    select: { id: true, email: true },
  });

  const accountId = account?.id || null;
  const email = account?.email || student.email || null;
  const firstName = student.first_name || "";
  const newBalance = student.balance;

  // Get the gutschrift record for the credit note number
  const gutschrift = await prisma.trainingInvoice.findUnique({
    where: { id: gutschriftId },
    select: { invoice_number_formatted: true, issue_date: true },
  });

  if (!gutschrift) {
    logger.warn("Cannot send refund notifications: gutschrift not found");
    return;
  }

  // Get company settings for branch name
  const companySettings = await getCompanySettings();
  const branchName = companySettings?.company_name || "Fahrschule";

  // Format amounts for display
  const amountFormatted = formatGermanAmount(Number(refundAmount.abs()));
  const newBalanceFormatted = formatGermanAmount(Number(newBalance));
  const creditNoteNumber = gutschrift.invoice_number_formatted || gutschriftId;

  // 1. Send email with PDF attachment
  if (email && pdfBuffer) {
    try {
      await sendGutschriftEmailService({
        email,
        firstName,
        creditNoteNumber,
        amount: amountFormatted,
        reason,
        refundDate: formatGermanDate(gutschrift.issue_date || new Date()),
        newBalance: newBalanceFormatted,
        branchName,
        pdfBuffer,
      });
      logger.info(`📧 Gutschrift email sent to ${email} (${creditNoteNumber})`);
    } catch (error) {
      logger.error("Failed to send gutschrift email:", error instanceof Error ? error : { error });
    }
  }

  // 2. Send push notification
  if (accountId) {
    try {
      await sendPushNotification(
        accountId,
        notificationTemplates.refundProcessed(amountFormatted, newBalanceFormatted)
      );
      logger.info(`📱 Refund push notification sent to account ${accountId}`);
    } catch (error) {
      logger.error(
        "Failed to send refund push notification:",
        error instanceof Error ? error : { error }
      );
    }
  }

  // 3. Create in-app notification
  if (accountId) {
    try {
      await createRefundNotification({
        accountId,
        creditNoteId: gutschriftId,
        creditNoteNumber,
        amount: amountFormatted,
        newBalance: newBalanceFormatted,
        reason,
      });
      logger.info(`🔔 Refund in-app notification created for account ${accountId}`);
    } catch (error) {
      logger.error(
        "Failed to create refund in-app notification:",
        error instanceof Error ? error : { error }
      );
    }
  }
}

/**
 * Create an invoice with line items
 * Note: invoice_number is auto-incremented Int in schema
 */
async function createInvoiceService(
  data: InvoiceInput,
  auditContext?: { userId?: string; ipAddress?: string; userAgent?: string }
) {
  const student = await prisma.student.findUnique({ where: { id: data.student_id } });
  if (!student) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Student"));
  }

  // Get tax configuration before transaction
  const taxConfig = await getTaxConfig();
  const { pricesIncludeTax } = taxConfig;

  // Calculate totals from line items
  let subtotal = new Decimal(0);
  let taxAmount = new Decimal(0);

  for (const item of data.line_items) {
    const qty = new Decimal(item.quantity);
    const unitPrice = new Decimal(item.unit_price);
    const lineTotal = qty.times(unitPrice);
    const taxRate = item.tax_rate ? new Decimal(item.tax_rate) : taxConfig.defaultTaxRate;
    const taxResult = calculateTax(lineTotal, taxRate, pricesIncludeTax);
    subtotal = subtotal.plus(taxResult.netAmount);
    taxAmount = taxAmount.plus(taxResult.taxAmount);
  }

  const totalAmount = subtotal.plus(taxAmount);

  const invoice = await prisma.$transaction(async tx => {
    // Generate invoice number
    const { prefix, year, sequence, formatted } = await generateInvoiceNumber(
      data.invoice_type || "SERVICE",
      tx
    );

    // Create invoice
    const createdInvoice = await tx.trainingInvoice.create({
      data: {
        student: { connect: { id: data.student_id } },
        invoice_prefix: prefix,
        invoice_year: year,
        invoice_sequence: sequence,
        invoice_number_formatted: formatted,
        invoice_type: data.invoice_type || "SERVICE",
        issue_date: data.issue_date || new Date(),
        due_date: data.due_date || new Date(Date.now() + 14 * 24 * 60 * 60 * 1000), // 14 days default
        subtotal,
        tax_amount: taxAmount,
        total_amount: totalAmount,
        amount_paid: new Decimal(0),
        balance_due: totalAmount,
        status: "DRAFT",
        payment_type: data.payment_type || "STANDARD",
        note: data.notes,
      },
    });

    // Create line items
    for (const item of data.line_items) {
      const qty = typeof item.quantity === "number" ? item.quantity : Number(item.quantity);
      const unitPrice = new Decimal(item.unit_price);
      const lineTotal = unitPrice.times(qty);
      const taxRate = item.tax_rate ? new Decimal(item.tax_rate) : taxConfig.defaultTaxRate;
      const taxResult = calculateTax(lineTotal, taxRate, pricesIncludeTax);

      await tx.invoice_line_items.create({
        data: {
          id: uuidv4(),
          TrainingInvoice: { connect: { id: createdInvoice.id } },
          description: item.description,
          quantity: qty,
          unit_price: unitPrice,
          tax_rate: taxRate,
          line_total: taxResult.netAmount,
          line_tax: taxResult.taxAmount,
          category: item.category as CoverageCategory | undefined,
        },
      });
    }

    // Create audit log
    await tx.invoiceAuditLog.create({
      data: {
        id: uuidv4(),
        TrainingInvoice: { connect: { id: createdInvoice.id } },
        action: "CREATED",
        performed_by: auditContext?.userId,
        ip_address: auditContext?.ipAddress,
        user_agent: auditContext?.userAgent,
        field_changes: {
          status: { old: null, new: "DRAFT" },
          total_amount: { old: null, new: totalAmount.toString() },
          invoice_number: { old: null, new: formatted },
        },
      },
    });

    return tx.trainingInvoice.findUnique({
      where: { id: createdInvoice.id },
      include: invoiceInclude,
    });
  });

  return invoice;
}

/**
 * Record a payment against an invoice
 * Handles both student invoices (student_id) and benefactor invoices (benefactor_id)
 */
async function recordInvoicePaymentService(data: InvoicePaymentInput) {
  const invoice = await prisma.trainingInvoice.findUnique({
    where: { id: data.invoice_id },
    include: { student: true, benefactor: true },
  });

  if (!invoice) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Invoice"));
  }

  // Determine payer type: student or benefactor
  const isStudentInvoice = !!invoice.student_id;
  const isBenefactorInvoice = !!invoice.benefactor_id;

  if (!isStudentInvoice && !isBenefactorInvoice) {
    throw new BadRequestError("Invoice must have either a student or benefactor");
  }

  const paymentAmount = new Decimal(data.amount);
  if (paymentAmount.lessThanOrEqualTo(0)) {
    throw new BadRequestError("Payment amount must be positive");
  }

  const balanceDue = invoice.balance_due ?? new Decimal(0);
  if (paymentAmount.greaterThan(balanceDue)) {
    throw new BadRequestError("Payment amount exceeds balance due");
  }

  const result = await prisma.$transaction(async tx => {
    // Create payment transaction - link to correct entity (student OR benefactor)
    const transaction = await tx.creditTransaction.create({
      data: {
        student: isStudentInvoice ? { connect: { id: invoice.student_id! } } : undefined,
        benefactor: isBenefactorInvoice ? { connect: { id: invoice.benefactor_id! } } : undefined,
        invoice: { connect: { id: data.invoice_id } },
        type: "TOP_UP",
        amount: paymentAmount,
        description: data.description || `Payment for invoice ${invoice.invoice_number}`,
        gateway_provider: data.gateway_provider,
        gateway_reference: data.gateway_reference,
        date: new Date(),
      },
      include: transactionInclude,
    });

    // Update invoice
    const currentAmountPaid = invoice.amount_paid ?? new Decimal(0);
    const newAmountPaid = currentAmountPaid.plus(paymentAmount);
    const newBalanceDue = balanceDue.minus(paymentAmount);
    const isPaid = newBalanceDue.isZero();

    await tx.trainingInvoice.update({
      where: { id: data.invoice_id },
      data: {
        amount_paid: newAmountPaid,
        balance_due: newBalanceDue,
        status: isPaid ? "PAID" : "SENT",
        paid_at: isPaid ? new Date() : null,
      },
    });

    // Sync financials based on payer type
    if (isStudentInvoice) {
      await syncStudentFinancials(invoice.student_id!, tx);

      // Update last transaction timestamp for student
      await tx.student.update({
        where: { id: invoice.student_id! },
        data: { last_transaction_at: new Date() },
      });
    } else if (isBenefactorInvoice) {
      await syncBenefactorFinancials(invoice.benefactor_id!, tx);

      // Update last transaction timestamp for benefactor
      await tx.benefactor.update({
        where: { id: invoice.benefactor_id! },
        data: { last_transaction_at: new Date() },
      });
    }

    return transaction;
  });

  // Clear booking restriction if applicable (only for student invoices)
  if (isStudentInvoice && invoice.student_id) {
    await clearBookingRestrictionService(invoice.student_id);
  }

  return result;
}

/**
 * Get transaction history for a student
 */
async function getStudentTransactionsService(
  studentId: string,
  options?: {
    startDate?: Date;
    endDate?: Date;
    type?: CreditTransactionType;
    limit?: number;
    offset?: number;
  }
) {
  const where: Prisma.CreditTransactionWhereInput = {
    student_id: studentId,
    ...(options?.startDate && { created_at: { gte: options.startDate } }),
    ...(options?.endDate && { created_at: { lte: options.endDate } }),
    ...(options?.type && { type: options.type }),
  };

  const [transactions, total] = await Promise.all([
    prisma.creditTransaction.findMany({
      where,
      include: transactionInclude,
      orderBy: { created_at: "desc" },
      take: options?.limit ?? 50,
      skip: options?.offset ?? 0,
    }),
    prisma.creditTransaction.count({ where }),
  ]);

  return { transactions, total };
}

/**
 * Get invoices for a student
 */
async function getStudentInvoicesService(
  studentId: string,
  options?: {
    status?: InvoiceStatus;
    startDate?: Date;
    endDate?: Date;
    limit?: number;
    offset?: number;
  }
) {
  const where: Prisma.TrainingInvoiceWhereInput = {
    student_id: studentId,
    ...(options?.status && { status: options.status }),
    ...(options?.startDate && { issue_date: { gte: options.startDate } }),
    ...(options?.endDate && { issue_date: { lte: options.endDate } }),
  };

  const [invoices, total] = await Promise.all([
    prisma.trainingInvoice.findMany({
      where,
      include: invoiceInclude,
      orderBy: { issue_date: "desc" },
      take: options?.limit ?? 50,
      skip: options?.offset ?? 0,
    }),
    prisma.trainingInvoice.count({ where }),
  ]);

  return { invoices, total };
}

/**
 * Update an invoice (only DRAFT invoices can be edited)
 */
async function updateInvoiceService(
  invoiceId: string,
  data: Partial<InvoiceInput>,
  auditContext?: { userId?: string; ipAddress?: string; userAgent?: string }
) {
  const currentInvoice = await prisma.trainingInvoice.findUnique({
    where: { id: invoiceId },
    include: { file: true },
  });

  if (!currentInvoice) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Invoice"));
  }

  if (currentInvoice.status !== "DRAFT") {
    throw new BadRequestError("Only DRAFT invoices can be edited");
  }

  return await prisma.$transaction(async tx => {
    // Track field changes for audit
    const fieldChanges: Record<string, { old: any; new: any }> = {};
    const updateData: any = {};

    if (data.issue_date) {
      fieldChanges.issue_date = { old: currentInvoice.issue_date, new: data.issue_date };
      updateData.issue_date = data.issue_date;
    }

    if (data.due_date) {
      fieldChanges.due_date = { old: currentInvoice.due_date, new: data.due_date };
      updateData.due_date = data.due_date;
    }

    if (data.notes) {
      fieldChanges.note = { old: currentInvoice.note, new: data.notes };
      updateData.note = data.notes;
    }

    // Update invoice
    const updatedInvoice = await tx.trainingInvoice.update({
      where: { id: invoiceId },
      data: updateData,
      include: invoiceInclude,
    });

    // Log audit
    if (Object.keys(fieldChanges).length > 0) {
      await tx.invoiceAuditLog.create({
        data: {
          id: uuidv4(),
          TrainingInvoice: { connect: { id: invoiceId } },
          action: "UPDATED",
          field_changes: fieldChanges,
          performed_by: auditContext?.userId,
          ip_address: auditContext?.ipAddress,
          user_agent: auditContext?.userAgent,
        },
      });
    }

    return updatedInvoice;
  });
}

/**
 * Finalize invoice: generate PDF, upload to S3, transition DRAFT → SENT
 */
async function finalizeInvoiceService(
  invoiceId: string,
  auditContext?: { userId?: string; ipAddress?: string; userAgent?: string }
): Promise<{ invoice: any; message: string }> {
  const invoice = await prisma.trainingInvoice.findUnique({
    where: { id: invoiceId },
    include: invoiceInclude,
  });

  if (!invoice) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Invoice"));
  }

  if (invoice.status !== "DRAFT") {
    throw new BadRequestError("Only DRAFT invoices can be finalized");
  }

  // Validate required fields
  if (!invoice.invoice_line_items || invoice.invoice_line_items.length === 0) {
    throw new BadRequestError("Invoice must have at least one line item");
  }

  return await prisma.$transaction(async tx => {
    // Update invoice status to SENT
    const finalizedInvoice = await tx.trainingInvoice.update({
      where: { id: invoiceId },
      data: {
        status: "SENT",
      },
      include: invoiceInclude,
    });

    // Log audit
    await tx.invoiceAuditLog.create({
      data: {
        id: uuidv4(),
        TrainingInvoice: { connect: { id: invoiceId } },
        action: "FINALIZED",
        field_changes: {
          status: { old: "DRAFT", new: "SENT" },
        },
        performed_by: auditContext?.userId,
        ip_address: auditContext?.ipAddress,
        user_agent: auditContext?.userAgent,
      },
    });

    // Create ledger entry for the finalized invoice (debt obligation)
    const entityType = finalizedInvoice.student_id ? "student" : "benefactor";
    const entityId = finalizedInvoice.student_id || finalizedInvoice.benefactor_id;

    if (entityId && finalizedInvoice.total_amount) {
      await createLedgerEntry(
        {
          entityType: entityType as "student" | "benefactor",
          entityId,
          entryType: LedgerEntryType.INVOICE_ISSUED,
          amount: new Decimal(finalizedInvoice.total_amount),
          referenceType: LedgerReferenceType.INVOICE,
          referenceId: invoiceId,
          description: `Rechnung ${finalizedInvoice.invoice_number_formatted || finalizedInvoice.invoice_number} erstellt`,
          recordedById: auditContext?.userId,
        },
        tx
      );
    }

    return {
      invoice: finalizedInvoice,
      message: "Invoice finalized successfully. PDF generation will be handled separately.",
    };
  });
}

/**
 * Void an invoice with payment reversal
 */
async function voidInvoiceService(
  invoiceId: string,
  reason: string,
  auditContext?: { userId?: string; ipAddress?: string; userAgent?: string }
) {
  const invoice = await prisma.trainingInvoice.findUnique({
    where: { id: invoiceId },
    include: {
      ...invoiceInclude,
      credit_transactions: true,
    },
  });

  if (!invoice) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Invoice"));
  }

  if (invoice.status === "VOID") {
    throw new BadRequestError("Invoice is already voided");
  }

  return await prisma.$transaction(async tx => {
    // Reverse any invoice payments (create adjustment transaction)
    if (invoice.amount_paid && invoice.amount_paid.greaterThan(0)) {
      if (invoice.student_id) {
        // Create adjustment transaction to reverse payment
        await tx.creditTransaction.create({
          data: {
            student_id: invoice.student_id,
            invoice_id: invoiceId,
            type: "ADJUSTMENT",
            amount: invoice.amount_paid, // Positive = adding back to balance
            description: `Stornierung von Rechnung ${invoice.invoice_number_formatted || invoice.invoice_number}`,
            date: new Date(),
          },
        });
      }
    }

    // Update invoice
    const voidedInvoice = await tx.trainingInvoice.update({
      where: { id: invoiceId },
      data: {
        status: "VOID",
        voided_at: new Date(),
        void_reason: reason,
        balance_due: new Decimal(0),
      },
      include: invoiceInclude,
    });

    // Log audit
    await tx.invoiceAuditLog.create({
      data: {
        id: uuidv4(),
        TrainingInvoice: { connect: { id: invoiceId } },
        action: "VOIDED",
        field_changes: {
          status: { old: invoice.status, new: "VOID" },
          void_reason: { old: null, new: reason },
        },
        performed_by: auditContext?.userId,
        ip_address: auditContext?.ipAddress,
        user_agent: auditContext?.userAgent,
      },
    });

    // Create ledger entry for the voided invoice (reverses the original debt)
    const entityType = invoice.student_id ? "student" : "benefactor";
    const entityId = invoice.student_id || invoice.benefactor_id;

    if (entityId && invoice.total_amount) {
      // ADJUSTMENT_CREDIT entry to reverse the original INVOICE_ISSUED
      // (Voiding reduces the debt/balance)
      await createLedgerEntry(
        {
          entityType: entityType as "student" | "benefactor",
          entityId,
          entryType: LedgerEntryType.ADJUSTMENT_CREDIT,
          amount: new Decimal(invoice.total_amount),
          referenceType: LedgerReferenceType.INVOICE,
          referenceId: invoiceId,
          description: `Stornierung: Rechnung ${invoice.invoice_number_formatted || invoice.invoice_number} - ${reason}`,
          recordedById: auditContext?.userId,
        },
        tx
      );
    }

    // Sync student financials from first principles after voiding
    if (invoice.student_id) {
      await syncStudentFinancials(invoice.student_id, tx);
    }

    return voidedInvoice;
  });
}

/**
 * Create a credit note (Gutschrift) linked to original invoice
 */
async function createCreditNoteService(
  originalInvoiceId: string,
  data: {
    reason: string;
    line_items?: LineItemInput[]; // If partial credit note
  },
  auditContext?: { userId?: string; ipAddress?: string; userAgent?: string }
) {
  const originalInvoice = await prisma.trainingInvoice.findUnique({
    where: { id: originalInvoiceId },
    include: invoiceInclude,
  });

  if (!originalInvoice) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Original invoice"));
  }

  if (originalInvoice.status !== "PAID" && originalInvoice.status !== "SENT") {
    throw new BadRequestError("Can only create credit notes for PAID or SENT invoices");
  }

  // Get tax configuration before transaction
  const cnTaxConfig = await getTaxConfig();
  const { pricesIncludeTax: cnPricesIncludeTax } = cnTaxConfig;

  return await prisma.$transaction(async tx => {
    // Generate GS-prefixed invoice number
    const { prefix, year, sequence, formatted } = await generateInvoiceNumber("CREDIT_NOTE", tx);

    // Determine credit note line items
    let lineItems: LineItemInput[];
    if (data.line_items) {
      // Partial credit note
      lineItems = data.line_items.map(item => ({
        ...item,
        quantity: -Math.abs(item.quantity), // Negative quantity
      }));
    } else {
      // Full credit note - negate all original line items
      lineItems = originalInvoice.invoice_line_items.map(item => ({
        description: item.description,
        quantity: -item.quantity,
        unit_price: item.unit_price,
        tax_rate: item.tax_rate,
        category: item.category,
      }));
    }

    // Calculate totals (will be negative)
    let subtotal = new Decimal(0);
    let taxAmount = new Decimal(0);

    for (const item of lineItems) {
      const lineTotal = new Decimal(item.quantity).times(item.unit_price);
      const taxRate = item.tax_rate ? new Decimal(item.tax_rate) : cnTaxConfig.defaultTaxRate;
      const taxResult = calculateTax(lineTotal, taxRate, cnPricesIncludeTax);
      subtotal = subtotal.plus(taxResult.netAmount);
      taxAmount = taxAmount.plus(taxResult.taxAmount);
    }

    const totalAmount = subtotal.plus(taxAmount);

    // Create credit note
    const creditNote = await tx.trainingInvoice.create({
      data: {
        student_id: originalInvoice.student_id,
        invoice_prefix: prefix,
        invoice_year: year,
        invoice_sequence: sequence,
        invoice_number_formatted: formatted,
        invoice_type: "CREDIT_NOTE",
        original_invoice_id: originalInvoiceId,
        issue_date: new Date(),
        due_date: new Date(), // Credit notes are immediate
        payment_type: originalInvoice.payment_type,
        status: "DRAFT",
        subtotal,
        tax_amount: taxAmount,
        total_amount: totalAmount,
        balance_due: totalAmount,
        note: `Gutschrift für Rechnung ${
          originalInvoice.invoice_number_formatted || originalInvoice.invoice_number
        } - ${data.reason}`,
      },
    });

    // Create line items
    for (const lineItem of lineItems) {
      const qty = new Decimal(lineItem.quantity);
      const price = new Decimal(lineItem.unit_price);
      const taxRate = lineItem.tax_rate
        ? new Decimal(lineItem.tax_rate)
        : cnTaxConfig.defaultTaxRate;
      const lineTotal = qty.times(price);
      const taxResult = calculateTax(lineTotal, taxRate, cnPricesIncludeTax);

      await tx.invoice_line_items.create({
        data: {
          id: uuidv4(),
          TrainingInvoice: { connect: { id: creditNote.id } },
          description: lineItem.description,
          quantity: lineItem.quantity,
          unit_price: lineItem.unit_price,
          tax_rate: taxRate,
          line_total: taxResult.netAmount,
          line_tax: taxResult.taxAmount,
          category: lineItem.category as CoverageCategory | undefined,
        },
      });
    }

    // Adjust original invoice balance
    await tx.trainingInvoice.update({
      where: { id: originalInvoiceId },
      data: {
        balance_due: { increment: totalAmount.abs() }, // Increase balance due
      },
    });

    // Create credit transaction and sync student financials
    if (originalInvoice.student_id) {
      // Create credit transaction
      await tx.creditTransaction.create({
        data: {
          student_id: originalInvoice.student_id,
          invoice_id: creditNote.id,
          type: "ADJUSTMENT",
          amount: totalAmount.abs(),
          description: `Gutschrift ${formatted}`,
          date: new Date(),
        },
      });

      // Create ledger entry for the credit note
      await createLedgerEntry(
        {
          entityType: "student",
          entityId: originalInvoice.student_id,
          entryType: LedgerEntryType.CREDIT_NOTE_APPLIED,
          amount: totalAmount.abs(),
          referenceType: LedgerReferenceType.CREDIT_NOTE,
          referenceId: creditNote.id,
          description: `Gutschrift ${formatted} für Rechnung ${originalInvoice.invoice_number_formatted || originalInvoice.invoice_number}`,
          recordedById: auditContext?.userId,
        },
        tx
      );

      // Sync student financials (balance, paid, to_pay) from first principles
      await syncStudentFinancials(originalInvoice.student_id, tx);
    }

    // Log audit
    await tx.invoiceAuditLog.create({
      data: {
        id: uuidv4(),
        TrainingInvoice: { connect: { id: creditNote.id } },
        action: "CREATED",
        field_changes: {
          type: { old: null, new: "CREDIT_NOTE" },
          original_invoice: { old: null, new: originalInvoiceId },
        },
        performed_by: auditContext?.userId,
        ip_address: auditContext?.ipAddress,
        user_agent: auditContext?.userAgent,
      },
    });

    return tx.trainingInvoice.findUnique({
      where: { id: creditNote.id },
      include: invoiceInclude,
    });
  });
}

export {
  getStudentBalanceService,
  canStudentBookService,
  createTopUpService,
  createDeductionService,
  createRefundService,
  createInvoiceService,
  updateInvoiceService,
  finalizeInvoiceService,
  voidInvoiceService,
  createCreditNoteService,
  recordInvoicePaymentService,
  getStudentTransactionsService,
  getStudentInvoicesService,
  generateInvoiceNumber,
  DEFAULT_CREDIT_LIMIT,
  DEFAULT_BENEFACTOR_CREDIT_LIMIT,
  TAX_RATE,
};

export type BookingEligibility = {
  canBook: boolean;
  reason?: string;
  balance: Decimal;
};

export type TopUpInput = {
  student_id: string;
  amount: Decimal | number;
  description?: string;
  gateway_provider?: string;
  gateway_reference?: string;
  auto_apply_to_invoices?: boolean;
};

export type DeductionInput = {
  student_id: string;
  amount: Decimal | number;
  description?: string;
  invoice_id?: string;
  check_benefactor_coverage?: boolean;
  category?: string;
};

export type RefundInput = {
  original_transaction_id: string;
  amount?: Decimal | number;
  reason?: string;
  gateway_provider?: string;
  gateway_reference?: string;
};

export type InvoiceInput = {
  student_id: string;
  invoice_type?: InvoiceType;
  issue_date?: Date;
  due_date?: Date;
  payment_type?: "CREDIT" | "STANDARD";
  notes?: string;
  line_items: LineItemInput[];
};

export type LineItemInput = {
  description: string;
  quantity: number;
  unit_price: Decimal | number;
  tax_rate?: Decimal | number;
  category?: CoverageCategory;
};

export type InvoicePaymentInput = {
  invoice_id: string;
  amount: Decimal | number;
  description?: string;
  gateway_provider?: string;
  gateway_reference?: string;
};
