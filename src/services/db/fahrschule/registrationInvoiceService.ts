/**
 * Registration Invoice Service
 *
 * Handles creation of registration invoices (Anmelderechnung) when a student is created.
 * These invoices are generated from auto-booked registration fees.
 */

import prisma from "../../../prismaClient.js";
import { CreditTransaction, TrainingInvoice, Prisma } from "@prisma/client";
import { Decimal } from "@prisma/client/runtime/library";
import { v4 as uuidv4 } from "uuid";
import { syncStudentFinancials } from "./reconciliation/index.js";
import { calculateTax, getTaxConfig } from "@/utils/tax-utils.js";

/**
 * Default payment terms in days
 */
const DEFAULT_PAYMENT_TERMS_DAYS = 14;

/**
 * Generate a formatted invoice number
 * Format: RE-{year}-{sequence} (e.g., RE-2025-00001)
 */
async function generateInvoiceNumber(
  prefix: string = "RE",
  tx?: Prisma.TransactionClient
): Promise<{
  formatted: string;
  year: number;
  sequence: number;
}> {
  const client = tx || prisma;
  const currentYear = new Date().getFullYear();

  // Get the next sequence number for this year and prefix
  const lastInvoice = await client.trainingInvoice.findFirst({
    where: {
      invoice_prefix: prefix,
      invoice_year: currentYear,
    },
    orderBy: {
      invoice_sequence: "desc",
    },
    select: {
      invoice_sequence: true,
    },
  });

  const nextSequence = (lastInvoice?.invoice_sequence || 0) + 1;
  const formatted = `${prefix}-${currentYear}-${String(nextSequence).padStart(5, "0")}`;

  return {
    formatted,
    year: currentYear,
    sequence: nextSequence,
  };
}

/**
 * Result of creating a registration invoice
 */
export interface CreateRegistrationInvoiceResult {
  invoice: TrainingInvoice;
  lineItems: Array<{
    id: string;
    description: string;
    quantity: number;
    unitPrice: Decimal;
    taxRate: Decimal;
    lineTotal: Decimal;
    lineTax: Decimal;
  }>;
}

/**
 * Create a registration invoice for a student from auto-booked fees
 *
 * IMPORTANT: This function is atomic - invoice creation, line items, and
 * transaction linking are all wrapped in a single database transaction.
 * If any operation fails, all changes are rolled back.
 *
 * @param studentId - The student's ID
 * @param transactions - Array of CreditTransactions from auto-booking
 * @param totalAmount - Total amount of all transactions
 * @param tx - Optional transaction client for atomic operations (if already in a transaction)
 * @returns The created invoice with line items
 */
export async function createRegistrationInvoiceService(
  studentId: string,
  transactions: CreditTransaction[],
  totalAmount: Decimal,
  tx?: Prisma.TransactionClient
): Promise<CreateRegistrationInvoiceResult> {
  if (transactions.length === 0) {
    throw new Error("Cannot create invoice with no transactions");
  }

  // If already in a transaction, use the provided client
  // Otherwise, wrap everything in a new transaction for atomicity
  if (tx) {
    return executeCreateRegistrationInvoice(studentId, transactions, totalAmount, tx);
  }

  // Wrap in transaction for atomicity
  return prisma.$transaction(async txClient => {
    return executeCreateRegistrationInvoice(studentId, transactions, totalAmount, txClient);
  });
}

/**
 * Internal implementation - executes the registration invoice creation
 * Must always be called within a transaction context
 */
async function executeCreateRegistrationInvoice(
  studentId: string,
  transactions: CreditTransaction[],
  totalAmount: Decimal,
  client: Prisma.TransactionClient
): Promise<CreateRegistrationInvoiceResult> {
  // Get tax configuration
  const taxConfig = await getTaxConfig();
  const { pricesIncludeTax, defaultTaxRate } = taxConfig;

  // Get student information for the invoice
  const student = await client.student.findUnique({
    where: { id: studentId },
    select: {
      id: true,
      first_name: true,
      last_name: true,
      email: true,
      branch: {
        select: {
          id: true,
          name: true,
        },
      },
    },
  });

  if (!student) {
    throw new Error("Student not found");
  }

  // Generate invoice number
  const invoiceNumber = await generateInvoiceNumber("RE", client);

  // Calculate tax and totals using tax utility
  const taxRate = defaultTaxRate;
  const taxResult = calculateTax(totalAmount, taxRate, pricesIncludeTax);
  const subtotal = taxResult.netAmount;
  const taxAmount = taxResult.taxAmount;
  const total = taxResult.grossAmount;

  // Set dates
  const issueDate = new Date();
  const dueDate = new Date();
  dueDate.setDate(dueDate.getDate() + DEFAULT_PAYMENT_TERMS_DAYS);

  // Create the invoice
  const invoice = await client.trainingInvoice.create({
    data: {
      student_id: studentId,
      issue_date: issueDate,
      due_date: dueDate,
      status: "SENT",
      payment_type: "STANDARD",
      invoice_type: "REGISTRATION",
      invoice_prefix: "RE",
      invoice_year: invoiceNumber.year,
      invoice_sequence: invoiceNumber.sequence,
      invoice_number_formatted: invoiceNumber.formatted,
      subtotal: subtotal,
      tax_amount: taxAmount,
      total_amount: total,
      balance_due: total,
      amount_paid: new Decimal(0),
      sent_at: new Date(),
      note: `Anmelderechnung für ${student.first_name} ${student.last_name}`,
    },
  });

  // Sync student financials (balance, to_pay, paid) from first principles
  await syncStudentFinancials(studentId, client);

  // Create invoice line items from transactions
  const lineItems: CreateRegistrationInvoiceResult["lineItems"] = [];

  for (const transaction of transactions) {
    const unitPrice = transaction.amount;
    const lineItemTax = calculateTax(unitPrice, taxRate, pricesIncludeTax);

    const lineItemId = uuidv4();

    await client.invoice_line_items.create({
      data: {
        id: lineItemId,
        invoice_id: invoice.id,
        description: transaction.description || "Anmeldegebühr",
        quantity: 1,
        unit_price: unitPrice,
        tax_rate: taxRate,
        line_total: lineItemTax.netAmount,
        line_tax: lineItemTax.taxAmount,
        price_list_item_id: transaction.price_list_item_id,
        category: "ALL",
      },
    });

    lineItems.push({
      id: lineItemId,
      description: transaction.description || "Anmeldegebühr",
      quantity: 1,
      unitPrice,
      taxRate,
      lineTotal: lineItemTax.netAmount,
      lineTax: lineItemTax.taxAmount,
    });

    // Link the transaction to the invoice
    await client.creditTransaction.update({
      where: { id: transaction.id },
      data: { invoice_id: invoice.id },
    });
  }

  return {
    invoice,
    lineItems,
  };
}

/**
 * Get registration invoices for a student
 */
export async function getRegistrationInvoicesForStudent(
  studentId: string
): Promise<TrainingInvoice[]> {
  return prisma.trainingInvoice.findMany({
    where: {
      student_id: studentId,
      invoice_type: "REGISTRATION",
      deleted_at: null,
    },
    include: {
      invoice_line_items: true,
      credit_transactions: true,
    },
    orderBy: {
      created_at: "desc",
    },
  });
}

/**
 * Get a registration invoice by ID
 */
export async function getRegistrationInvoiceById(
  invoiceId: string
): Promise<TrainingInvoice | null> {
  return prisma.trainingInvoice.findFirst({
    where: {
      id: invoiceId,
      invoice_type: "REGISTRATION",
      deleted_at: null,
    },
    include: {
      student: {
        select: {
          id: true,
          first_name: true,
          last_name: true,
          email: true,
          address: true,
          city: true,
          postcode: true,
          country: true,
        },
      },
      invoice_line_items: {
        orderBy: {
          created_at: "asc",
        },
      },
      credit_transactions: true,
    },
  });
}

/**
 * Mark a registration invoice as paid
 */
export async function markRegistrationInvoicePaid(
  invoiceId: string,
  paidAmount?: Decimal
): Promise<TrainingInvoice> {
  const invoice = await prisma.trainingInvoice.findUnique({
    where: { id: invoiceId },
  });

  if (!invoice) {
    throw new Error("Invoice not found");
  }

  const amountPaid = paidAmount || invoice.total_amount || new Decimal(0);
  const balanceDue = (invoice.total_amount || new Decimal(0)).sub(amountPaid);

  // Note: InvoiceStatus enum only has DRAFT, SENT, PAID, OVERDUE, VOID
  // If partially paid, keep as SENT (or OVERDUE if past due date)
  const isPastDue = invoice.due_date && invoice.due_date < new Date();
  const isFullyPaid = balanceDue.lte(0);

  let newStatus: "PAID" | "SENT" | "OVERDUE" = "SENT";
  if (isFullyPaid) {
    newStatus = "PAID";
  } else if (isPastDue) {
    newStatus = "OVERDUE";
  }

  return prisma.trainingInvoice.update({
    where: { id: invoiceId },
    data: {
      status: newStatus,
      amount_paid: amountPaid,
      balance_due: isFullyPaid ? new Decimal(0) : balanceDue,
      paid_at: isFullyPaid ? new Date() : null,
    },
  });
}

/**
 * Void a registration invoice
 */
export async function voidRegistrationInvoice(
  invoiceId: string,
  reason: string
): Promise<TrainingInvoice> {
  return prisma.$transaction(async tx => {
    // Get the invoice with transactions
    const invoice = await tx.trainingInvoice.findUnique({
      where: { id: invoiceId },
      include: {
        credit_transactions: true,
      },
    });

    if (!invoice) {
      throw new Error("Invoice not found");
    }

    if (invoice.status === "PAID") {
      throw new Error("Cannot void a paid invoice");
    }

    // Void the invoice
    const voidedInvoice = await tx.trainingInvoice.update({
      where: { id: invoiceId },
      data: {
        status: "VOID",
        voided_at: new Date(),
        void_reason: reason,
      },
    });

    // Reverse the credit transactions by creating refund transactions
    for (const transaction of invoice.credit_transactions) {
      if (transaction.type === "DEDUCTION" && transaction.auto_booked) {
        // Create a refund transaction
        await tx.creditTransaction.create({
          data: {
            student_id: transaction.student_id,
            amount: transaction.amount,
            type: "REFUND",
            description: `Storno: ${transaction.description}`,
            date: new Date(),
            auto_booked: false,
            original_transaction_id: transaction.id,
            refund_reason: reason,
          },
        });
      }
    }

    // Sync student financials (balance, to_pay, paid) from first principles
    if (invoice.student_id) {
      await syncStudentFinancials(invoice.student_id, tx);
    }

    return voidedInvoice;
  });
}
