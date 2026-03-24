/**
 * Appointment Invoice Service
 *
 * Handles automatic invoice generation when appointments are booked.
 * Supports immediate invoice creation with optional email delivery.
 */

import prisma from "../../../prismaClient.js";
import { v4 as uuidv4 } from "uuid";
import { Decimal } from "@prisma/client/runtime/library";
import { CreditTransactionType } from "@prisma/client";
import { sendInvoiceEmail } from "../../email/invoiceEmailService.js";
import { getInvoicePDFService } from "./invoiceService.js";
import { serviceMessages } from "../../../utils/service-translation-helper.js";
import { NotFoundError } from "@/middleware/appError.js";
import { createGutschriftForRefund, generateAndStoreGutschriftPDF } from "./gutschriftService.js";
import { syncBenefactorFinancials, syncStudentFinancials } from "./reconciliation/index.js";
import { calculateLineTax, getTaxConfig } from "@/utils/tax-utils.js";

// Include relations for invoice queries
const invoiceInclude = {
  student: true,
  benefactor: true,
  invoice_line_items: true,
};

/** Billing timing setting */
type BillingTiming = "IMMEDIATE" | "ON_COMPLETION";

/**
 * Options for creating an appointment invoice
 */
interface CreateAppointmentInvoiceOptions {
  /** ID of the created appointment */
  appointment_id: string;
  /** Student being billed */
  student_id: string;
  /** Optional benefactor to bill instead of student */
  benefactor_id?: string;
  /** Product/lesson type ID */
  product_id: string;
  /** Class ID */
  class_id: string;
  /** Number of units (lessons) */
  units: number;
  /** Price per unit from price list */
  price_per_unit: number | Decimal;
  /** Whether to finalize and email the invoice */
  email_invoice: boolean;
  /** Language for email content */
  language: string;
  /** Optional appointment description for line item */
  description?: string;
  /** Billing timing - determines invoice type */
  billing_timing: BillingTiming;
  /** Scheduled lesson date (for advance payment description) */
  lesson_date?: Date;
  /** Completed lesson date (for service invoice description) */
  completed_date?: Date;
  /** Audit context for tracking who created the invoice */
  audit_context?: {
    userId?: string;
    ipAddress?: string;
    userAgent?: string;
  };
}

/**
 * Result of invoice creation
 */
interface AppointmentInvoiceResult {
  invoice_id: string;
  invoice_number: string;
  status: "DRAFT" | "SENT";
  email_sent: boolean;
  total_amount: Decimal;
}

// Prisma transaction client type - exported for use in other services
export type PrismaTransactionClient = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

/**
 * Generate German-compliant invoice number
 * Format: RE-YYYY-XXXXX (e.g., RE-2025-00001)
 */
async function generateInvoiceNumber(
  invoiceType:
    | "SERVICE"
    | "REGISTRATION"
    | "ADVANCE_PAYMENT"
    | "CREDIT_NOTE"
    | "STATEMENT"
    | "RECEIPT",
  tx: PrismaTransactionClient
): Promise<{
  prefix: string;
  year: number;
  sequence: number;
  formatted: string;
}> {
  const prefixes: Record<string, string> = {
    SERVICE: "RE",
    REGISTRATION: "AN",
    ADVANCE_PAYMENT: "VZ",
    CREDIT_NOTE: "GS",
    STATEMENT: "KA",
    RECEIPT: "QU", // Quittung - payment received confirmation
  };

  const prefix = prefixes[invoiceType] || "RE";
  const year = new Date().getFullYear();

  // Get the highest sequence for this prefix and year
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
  const formatted = `${prefix}-${year}-${String(sequence).padStart(5, "0")}`;

  return { prefix, year, sequence, formatted };
}

/**
 * Create an invoice for an appointment booking
 *
 * This function:
 * 1. Creates a DRAFT invoice with line items
 * 2. If email_invoice is true, finalizes (DRAFT → SENT) and sends email with PDF
 *
 * @param options - Invoice creation options
 * @returns Invoice creation result
 */
export async function createAppointmentInvoice(
  options: CreateAppointmentInvoiceOptions
): Promise<AppointmentInvoiceResult> {
  const {
    appointment_id,
    student_id,
    benefactor_id,
    product_id,
    // class_id is provided but not needed for invoice generation
    units,
    price_per_unit,
    email_invoice,
    // language is available for future localization of invoice content
    description,
    billing_timing,
    lesson_date,
    completed_date,
    audit_context,
  } = options;

  // Determine invoice type based on billing timing
  // IMMEDIATE = Advance payment (Vorauszahlung) - paid before lesson
  // ON_COMPLETION = Service invoice (Rechnung) - paid after lesson
  const invoiceType = billing_timing === "IMMEDIATE" ? "ADVANCE_PAYMENT" : "SERVICE";

  // Validate student exists
  const student = await prisma.student.findUnique({
    where: { id: student_id },
    include: { branch: true },
  });

  if (!student) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Student"));
  }

  // Get product name for line item description
  const product = await prisma.priceListEntryType.findUnique({
    where: { id: product_id },
    select: { name: true },
  });

  // Fetch appointment details with instructor for enhanced line description
  const appointment = await prisma.trainingAppointment.findUnique({
    where: { id: appointment_id },
    select: {
      start: true,
      end: true,
      instructor: {
        select: {
          first_name: true,
          last_name: true,
        },
      },
    },
  });

  // Get tax configuration before transaction
  const taxConfig = await getTaxConfig();
  const { pricesIncludeTax, defaultTaxRate } = taxConfig;

  // Calculate totals using tax utility
  const unitPrice = new Decimal(price_per_unit.toString());
  const quantity = units;
  const lineTaxResult = calculateLineTax(unitPrice, quantity, defaultTaxRate, pricesIncludeTax);
  const subtotal = lineTaxResult.netAmount;
  const taxAmount = lineTaxResult.taxAmount;
  const totalAmount = lineTaxResult.grossAmount;
  const lineTotal = lineTaxResult.netAmount;
  const lineTax = lineTaxResult.taxAmount;

  // Format date for description
  const formatDateForDescription = (date: Date | undefined): string => {
    if (!date) {
      return "";
    }
    return date.toLocaleDateString("de-DE", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  };

  // Format time for description (HH:MM Uhr)
  const formatTimeForDescription = (date: Date | undefined): string => {
    if (!date) {
      return "";
    }
    return (
      date.toLocaleTimeString("de-DE", {
        hour: "2-digit",
        minute: "2-digit",
      }) + " Uhr"
    );
  };

  // Build line item description based on billing timing
  // For benefactor invoices, includes student name and appointment details for clarity
  const buildLineDescription = (): string => {
    const productName = product?.name || "Fahrstunde";
    if (description) {
      return description;
    }

    // For benefactor invoices, include student name for clarity
    const studentRef =
      benefactor_id && student ? ` - ${student.first_name} ${student.last_name}` : "";

    // Include appointment time if available
    const timeRef = appointment?.start ? `, ${formatTimeForDescription(appointment.start)}` : "";

    // Include instructor name if available (for benefactor invoices)
    const instructorRef =
      benefactor_id && appointment?.instructor
        ? `, Fahrlehrer: ${appointment.instructor.first_name} ${appointment.instructor.last_name}`
        : "";

    if (billing_timing === "IMMEDIATE" && lesson_date) {
      // Advance payment format with student and appointment details
      return `Vorauszahlung: ${productName}${studentRef}, ${formatDateForDescription(lesson_date)}${timeRef}${instructorRef}`;
    } else if (billing_timing === "ON_COMPLETION" && completed_date) {
      // Service invoice format with student and appointment details
      return `${productName}${studentRef} (erbracht am ${formatDateForDescription(completed_date)}${timeRef})${instructorRef}`;
    }
    return `${productName}${studentRef}`;
  };

  // Create invoice with line items in a transaction
  const invoice = await prisma.$transaction(async tx => {
    // Generate invoice number based on invoice type
    const { prefix, year, sequence, formatted } = await generateInvoiceNumber(invoiceType, tx);

    // Default due date: 14 days from now
    const dueDate = new Date();
    dueDate.setDate(dueDate.getDate() + 14);

    // Determine delivery date (Leistungsdatum) - required by §14 UStG
    // For ADVANCE_PAYMENT: delivery_date is the scheduled lesson date
    // For SERVICE: delivery_date is the completed lesson date
    const deliveryDate =
      billing_timing === "IMMEDIATE" ? lesson_date : completed_date || new Date();

    // Create the invoice
    const createdInvoice = await tx.trainingInvoice.create({
      data: {
        student: { connect: { id: student_id } },
        ...(benefactor_id && { benefactor: { connect: { id: benefactor_id } } }),
        invoice_prefix: prefix,
        invoice_year: year,
        invoice_sequence: sequence,
        invoice_number_formatted: formatted,
        invoice_type: invoiceType,
        issue_date: new Date(),
        due_date: dueDate,
        delivery_date: deliveryDate, // Leistungsdatum (§14 UStG)
        subtotal,
        tax_amount: taxAmount,
        total_amount: totalAmount,
        amount_paid: new Decimal(0),
        balance_due: totalAmount,
        status: "DRAFT",
        payment_type: "STANDARD",
        note:
          invoiceType === "ADVANCE_PAYMENT"
            ? `Vorauszahlung für Termin ${appointment_id}`
            : `Rechnung für erbrachte Leistung - Termin ${appointment_id}`,
      },
    });

    // Create line item for the appointment
    await tx.invoice_line_items.create({
      data: {
        id: uuidv4(),
        TrainingInvoice: { connect: { id: createdInvoice.id } },
        description: buildLineDescription(),
        quantity,
        unit_price: unitPrice,
        tax_rate: defaultTaxRate,
        line_total: lineTotal,
        line_tax: lineTax,
        // Link to appointment for reference
        appointment_id,
      },
    });

    // Create audit log
    await tx.invoiceAuditLog.create({
      data: {
        id: uuidv4(),
        TrainingInvoice: { connect: { id: createdInvoice.id } },
        action: "CREATED",
        performed_by: audit_context?.userId,
        ip_address: audit_context?.ipAddress,
        user_agent: audit_context?.userAgent,
        field_changes: {
          status: { old: null, new: "DRAFT" },
          total_amount: { old: null, new: totalAmount.toString() },
          invoice_number: { old: null, new: formatted },
          source: { old: null, new: "appointment_booking" },
          appointment_id: { old: null, new: appointment_id },
        },
      },
    });

    // Sync benefactor financials if this is a benefactor invoice
    if (benefactor_id) {
      await syncBenefactorFinancials(benefactor_id, tx);
    }

    return tx.trainingInvoice.findUnique({
      where: { id: createdInvoice.id },
      include: invoiceInclude,
    });
  });

  if (!invoice) {
    throw new Error("Failed to create invoice");
  }

  let emailSent = false;
  let finalStatus: "DRAFT" | "SENT" = "DRAFT";

  // If email_invoice is true, finalize and send
  if (email_invoice) {
    try {
      // Finalize invoice (DRAFT → SENT)
      await prisma.$transaction(async tx => {
        await tx.trainingInvoice.update({
          where: { id: invoice.id },
          data: { status: "SENT" },
        });

        await tx.invoiceAuditLog.create({
          data: {
            id: uuidv4(),
            TrainingInvoice: { connect: { id: invoice.id } },
            action: "FINALIZED",
            field_changes: {
              status: { old: "DRAFT", new: "SENT" },
            },
            performed_by: audit_context?.userId,
            ip_address: audit_context?.ipAddress,
            user_agent: audit_context?.userAgent,
          },
        });
      });

      finalStatus = "SENT";

      // Generate PDF
      const pdfBuffer = await getInvoicePDFService(invoice.id);

      // Send email with PDF attachment
      const emailResult = await sendInvoiceEmail({
        invoiceId: invoice.id,
        attachPdf: true,
        pdfBuffer,
        templateType: "invoice",
      });

      emailSent = emailResult.success;

      if (emailResult.success) {
        console.log(
          `📧 Invoice ${invoice.invoice_number_formatted} sent to ${benefactor_id ? "benefactor" : "student"}`
        );
      } else {
        console.warn(`⚠️ Failed to send invoice email: ${emailResult.error}`);
      }
    } catch (error) {
      console.error("Error finalizing/sending invoice:", error);
      // Invoice is still created, just not sent
      // Don't throw - let the appointment creation succeed
    }
  }

  return {
    invoice_id: invoice.id,
    invoice_number: invoice.invoice_number_formatted || `RE-${invoice.invoice_number}`,
    status: finalStatus,
    email_sent: emailSent,
    total_amount: totalAmount,
  };
}

/**
 * Options for transaction-aware invoice creation
 * Note: Does not include email_invoice - email should be sent outside the transaction
 */
interface CreateAppointmentInvoiceWithTxOptions {
  /** ID of the created appointment */
  appointment_id: string;
  /** Student being billed */
  student_id: string;
  /** Optional benefactor to bill instead of student */
  benefactor_id?: string;
  /** Product/lesson type ID */
  product_id?: string;
  /** Class ID */
  class_id?: string;
  /** Number of units (lessons) */
  units: number;
  /** Price per unit from price list */
  price_per_unit: number | Decimal;
  /** Optional appointment description for line item */
  description?: string;
  /** Billing timing - determines invoice type */
  billing_timing: BillingTiming;
  /** Scheduled lesson date (for advance payment description) */
  lesson_date?: Date;
  /** Completed lesson date (for service invoice description) */
  completed_date?: Date;
  /** Audit context for tracking who created the invoice */
  audit_context?: {
    userId?: string;
    ipAddress?: string;
    userAgent?: string;
  };
}

/**
 * Result of transaction-aware invoice creation
 * Includes invoice record for follow-up operations (e.g., email sending)
 */
interface AppointmentInvoiceWithTxResult {
  invoice_id: string;
  invoice_number: string;
  total_amount: Decimal;
  student_id: string;
  benefactor_id?: string;
}

/**
 * Create an invoice for an appointment booking within an existing transaction.
 *
 * This is the transaction-aware version that:
 * 1. Uses the provided transaction client (no nested transaction)
 * 2. Creates a DRAFT invoice with line items
 * 3. Does NOT send email (caller should do this after transaction commits)
 *
 * Use this function when you need to create an invoice as part of a larger
 * atomic operation (e.g., booking approval where appointment + invoice must
 * both succeed or both fail).
 *
 * @param tx - Prisma transaction client
 * @param options - Invoice creation options
 * @returns Invoice creation result
 */
export async function createAppointmentInvoiceWithTx(
  tx: PrismaTransactionClient,
  options: CreateAppointmentInvoiceWithTxOptions
): Promise<AppointmentInvoiceWithTxResult> {
  const {
    appointment_id,
    student_id,
    benefactor_id,
    product_id,
    units,
    price_per_unit,
    description,
    billing_timing,
    lesson_date,
    completed_date,
    audit_context,
  } = options;

  // Determine invoice type based on billing timing
  // IMMEDIATE = Advance payment (Vorauszahlung) - paid before lesson
  // ON_COMPLETION = Service invoice (Rechnung) - paid after lesson
  const invoiceType = billing_timing === "IMMEDIATE" ? "ADVANCE_PAYMENT" : "SERVICE";

  // Validate student exists (within transaction)
  const student = await tx.student.findUnique({
    where: { id: student_id },
    include: { branch: true },
  });

  if (!student) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Student"));
  }

  // Get product name for line item description (if product_id provided)
  let productName = "Fahrstunde";
  if (product_id) {
    const product = await tx.priceListEntryType.findUnique({
      where: { id: product_id },
      select: { name: true },
    });
    productName = product?.name || "Fahrstunde";
  }

  // Fetch appointment details with instructor for enhanced line description (within transaction)
  const appointment = await tx.trainingAppointment.findUnique({
    where: { id: appointment_id },
    select: {
      start: true,
      end: true,
      instructor: {
        select: {
          first_name: true,
          last_name: true,
        },
      },
    },
  });

  // Get tax configuration
  const txTaxConfig = await getTaxConfig();

  // Calculate totals using tax utility
  const unitPrice = new Decimal(price_per_unit.toString());
  const quantity = units;
  const txLineTaxResult = calculateLineTax(
    unitPrice,
    quantity,
    txTaxConfig.defaultTaxRate,
    txTaxConfig.pricesIncludeTax
  );
  const subtotal = txLineTaxResult.netAmount;
  const taxAmount = txLineTaxResult.taxAmount;
  const totalAmount = txLineTaxResult.grossAmount;
  const lineTotal = txLineTaxResult.netAmount;
  const lineTax = txLineTaxResult.taxAmount;

  // Format date for description
  const formatDateForDescription = (date: Date | undefined): string => {
    if (!date) {
      return "";
    }
    return date.toLocaleDateString("de-DE", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  };

  // Format time for description (HH:MM Uhr)
  const formatTimeForDescription = (date: Date | undefined): string => {
    if (!date) {
      return "";
    }
    return (
      date.toLocaleTimeString("de-DE", {
        hour: "2-digit",
        minute: "2-digit",
      }) + " Uhr"
    );
  };

  // Build line item description based on billing timing
  // For benefactor invoices, includes student name and appointment details for clarity
  const buildLineDescription = (): string => {
    if (description) {
      return description;
    }

    // For benefactor invoices, include student name for clarity
    const studentRef =
      benefactor_id && student ? ` - ${student.first_name} ${student.last_name}` : "";

    // Include appointment time if available
    const timeRef = appointment?.start ? `, ${formatTimeForDescription(appointment.start)}` : "";

    // Include instructor name if available (for benefactor invoices)
    const instructorRef =
      benefactor_id && appointment?.instructor
        ? `, Fahrlehrer: ${appointment.instructor.first_name} ${appointment.instructor.last_name}`
        : "";

    if (billing_timing === "IMMEDIATE" && lesson_date) {
      // Advance payment format with student and appointment details
      return `Vorauszahlung: ${productName}${studentRef}, ${formatDateForDescription(lesson_date)}${timeRef}${instructorRef}`;
    } else if (billing_timing === "ON_COMPLETION" && completed_date) {
      // Service invoice format with student and appointment details
      return `${productName}${studentRef} (erbracht am ${formatDateForDescription(completed_date)}${timeRef})${instructorRef}`;
    }
    return `${productName}${studentRef}`;
  };

  // Generate invoice number based on invoice type (using transaction)
  const { prefix, year, sequence, formatted } = await generateInvoiceNumber(invoiceType, tx);

  // Default due date: 14 days from now
  const dueDate = new Date();
  dueDate.setDate(dueDate.getDate() + 14);

  // Determine delivery date (Leistungsdatum) - required by §14 UStG
  // For ADVANCE_PAYMENT: delivery_date is the scheduled lesson date
  // For SERVICE: delivery_date is the completed lesson date
  const deliveryDate = billing_timing === "IMMEDIATE" ? lesson_date : completed_date || new Date();

  // Create the invoice (within the provided transaction)
  const createdInvoice = await tx.trainingInvoice.create({
    data: {
      student: { connect: { id: student_id } },
      ...(benefactor_id && { benefactor: { connect: { id: benefactor_id } } }),
      invoice_prefix: prefix,
      invoice_year: year,
      invoice_sequence: sequence,
      invoice_number_formatted: formatted,
      invoice_type: invoiceType,
      issue_date: new Date(),
      due_date: dueDate,
      delivery_date: deliveryDate, // Leistungsdatum (§14 UStG)
      subtotal,
      tax_amount: taxAmount,
      total_amount: totalAmount,
      amount_paid: new Decimal(0),
      balance_due: totalAmount,
      status: "DRAFT",
      payment_type: "STANDARD",
      note:
        invoiceType === "ADVANCE_PAYMENT"
          ? `Vorauszahlung für Termin ${appointment_id}`
          : `Rechnung für erbrachte Leistung - Termin ${appointment_id}`,
    },
  });

  // Create line item for the appointment
  await tx.invoice_line_items.create({
    data: {
      id: uuidv4(),
      TrainingInvoice: { connect: { id: createdInvoice.id } },
      description: buildLineDescription(),
      quantity,
      unit_price: unitPrice,
      tax_rate: txTaxConfig.defaultTaxRate,
      line_total: lineTotal,
      line_tax: lineTax,
      // Link to appointment for reference
      appointment_id,
    },
  });

  // Create audit log
  await tx.invoiceAuditLog.create({
    data: {
      id: uuidv4(),
      TrainingInvoice: { connect: { id: createdInvoice.id } },
      action: "CREATED",
      performed_by: audit_context?.userId,
      ip_address: audit_context?.ipAddress,
      user_agent: audit_context?.userAgent,
      field_changes: {
        status: { old: null, new: "DRAFT" },
        total_amount: { old: null, new: totalAmount.toString() },
        invoice_number: { old: null, new: formatted },
        source: { old: null, new: "appointment_booking_tx" },
        appointment_id: { old: null, new: appointment_id },
      },
    },
  });

  // Sync benefactor financials if this is a benefactor invoice
  if (benefactor_id) {
    await syncBenefactorFinancials(benefactor_id, tx);
  }

  return {
    invoice_id: createdInvoice.id,
    invoice_number: formatted,
    total_amount: totalAmount,
    student_id,
    benefactor_id,
  };
}

/**
 * Finalize and send invoice email after transaction commits.
 * Call this AFTER the transaction that created the invoice has successfully committed.
 *
 * @param invoiceId - ID of the invoice to finalize and send
 * @param auditContext - Audit trail context
 * @returns Whether email was sent successfully
 */
export async function finalizeAndSendInvoiceEmail(
  invoiceId: string,
  auditContext?: { userId?: string; ipAddress?: string; userAgent?: string }
): Promise<boolean> {
  try {
    // Finalize invoice (DRAFT → SENT)
    await prisma.$transaction(async tx => {
      await tx.trainingInvoice.update({
        where: { id: invoiceId },
        data: { status: "SENT" },
      });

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
    });

    // Generate PDF
    const pdfBuffer = await getInvoicePDFService(invoiceId);

    // Send email with PDF attachment
    const emailResult = await sendInvoiceEmail({
      invoiceId,
      attachPdf: true,
      pdfBuffer,
      templateType: "invoice",
    });

    if (emailResult.success) {
      const invoice = await prisma.trainingInvoice.findUnique({
        where: { id: invoiceId },
        select: { invoice_number_formatted: true, benefactor_id: true },
      });
      console.log(
        `📧 Invoice ${invoice?.invoice_number_formatted} sent to ${invoice?.benefactor_id ? "benefactor" : "student"}`
      );
    } else {
      console.warn(`⚠️ Failed to send invoice email: ${emailResult.error}`);
    }

    return emailResult.success;
  } catch (error) {
    console.error("Error finalizing/sending invoice:", error);
    return false;
  }
}

/**
 * Void an invoice when an appointment is cancelled
 *
 * @param appointmentId - The appointment ID to find associated invoices
 * @param reason - Reason for voiding
 * @param auditContext - Audit trail context
 * @param options - Additional options
 * @param options.includePaid - Whether to also void PAID invoices (use after creating Gutschrift)
 * @param options.softDeleteDrafts - Whether to soft delete DRAFT invoices instead of voiding
 */
export async function voidAppointmentInvoice(
  appointmentId: string,
  reason: string,
  auditContext?: { userId?: string; ipAddress?: string; userAgent?: string },
  options?: { includePaid?: boolean; softDeleteDrafts?: boolean }
): Promise<void> {
  const { includePaid = false, softDeleteDrafts = true } = options || {};

  // Find invoices linked to this appointment via line items
  const lineItems = await prisma.invoice_line_items.findMany({
    where: { appointment_id: appointmentId },
    select: { invoice_id: true },
  });

  if (lineItems.length === 0) {
    console.log(`No invoices found for appointment ${appointmentId}`);
    return;
  }

  const invoiceIds = [...new Set(lineItems.map(item => item.invoice_id))];

  for (const invoiceId of invoiceIds) {
    const invoice = await prisma.trainingInvoice.findUnique({
      where: { id: invoiceId },
    });

    // Skip already voided invoices
    if (!invoice || invoice.status === "VOID" || invoice.deleted_at) {
      continue;
    }

    // Skip PAID invoices unless includePaid is true
    // (PAID invoices should only be voided after Gutschrift is created)
    if (invoice.status === "PAID" && !includePaid) {
      continue;
    }

    // Handle DRAFT invoices - soft delete instead of void
    if (invoice.status === "DRAFT" && softDeleteDrafts) {
      await prisma.$transaction(async tx => {
        await tx.trainingInvoice.update({
          where: { id: invoiceId },
          data: { deleted_at: new Date() },
        });

        await tx.invoiceAuditLog.create({
          data: {
            id: uuidv4(),
            TrainingInvoice: { connect: { id: invoiceId } },
            action: "DELETED",
            field_changes: {
              deleted_at: { old: null, new: new Date().toISOString() },
              reason: { old: null, new: reason },
            },
            performed_by: auditContext?.userId,
            ip_address: auditContext?.ipAddress,
            user_agent: auditContext?.userAgent,
          },
        });
      });
      console.log(`🗑️ Soft deleted draft invoice ${invoice.invoice_number_formatted}`);
      continue;
    }

    await prisma.$transaction(async tx => {
      await tx.trainingInvoice.update({
        where: { id: invoiceId },
        data: {
          status: "VOID",
          voided_at: new Date(),
          void_reason: reason,
        },
      });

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
    });

    console.log(`✅ Voided invoice ${invoice.invoice_number_formatted} for cancelled appointment`);
  }
}

/**
 * Result from processing a cancellation refund
 */
export interface CancellationRefundResult {
  /** Total amount refunded (credited to student/benefactor balance) */
  refundAmount: Decimal;
  /** IDs of credit notes (Gutschriften) created */
  creditNoteIds: string[];
  /** IDs of invoices that were voided */
  voidedInvoiceIds: string[];
  /** IDs of invoices that were deleted (drafts) */
  deletedInvoiceIds: string[];
}

/**
 * Process refund and credit note generation when an appointment is cancelled.
 *
 * This function handles all invoice-related cleanup when an appointment is cancelled:
 *
 * 1. PAID/PARTIAL invoices:
 *    - Creates a refund credit transaction
 *    - Credits the original payer's balance (student or benefactor)
 *    - Creates a Gutschrift (credit note) document
 *    - Voids the original invoice
 *
 * 2. SENT (unpaid) invoices:
 *    - Voids the invoice (no refund needed)
 *
 * 3. DRAFT invoices:
 *    - Soft deletes the invoice (never sent to customer)
 *
 * @param appointmentId - The ID of the cancelled appointment
 * @param cancelReason - Reason for the cancellation (will appear on Gutschrift)
 * @param cancelledBy - ID of the user who cancelled the appointment
 * @param auditContext - Context for audit logging
 * @returns Result with refund amounts and document IDs
 */
export async function processAppointmentCancellationRefund(
  appointmentId: string,
  cancelReason: string,
  cancelledBy?: string,
  auditContext?: { userId?: string; ipAddress?: string; userAgent?: string }
): Promise<CancellationRefundResult> {
  const result: CancellationRefundResult = {
    refundAmount: new Decimal(0),
    creditNoteIds: [],
    voidedInvoiceIds: [],
    deletedInvoiceIds: [],
  };

  // Find all invoices linked to this appointment via line items
  const lineItems = await prisma.invoice_line_items.findMany({
    where: { appointment_id: appointmentId },
    include: {
      TrainingInvoice: {
        include: {
          student: true,
          benefactor: true,
        },
      },
    },
  });

  if (lineItems.length === 0) {
    console.log(`No invoices found for appointment ${appointmentId}`);
    return result;
  }

  // Group by invoice to avoid processing same invoice multiple times
  const invoiceMap = new Map<
    string,
    {
      invoice: NonNullable<(typeof lineItems)[0]["TrainingInvoice"]>;
      lineItems: typeof lineItems;
    }
  >();

  for (const item of lineItems) {
    if (item.TrainingInvoice) {
      const existing = invoiceMap.get(item.TrainingInvoice.id);
      if (existing) {
        existing.lineItems.push(item);
      } else {
        invoiceMap.set(item.TrainingInvoice.id, {
          invoice: item.TrainingInvoice,
          lineItems: [item],
        });
      }
    }
  }

  // Process each invoice
  for (const [invoiceId, { invoice, lineItems: items }] of invoiceMap) {
    // Skip already voided or deleted invoices
    if (invoice.status === "VOID" || invoice.deleted_at) {
      console.log(`Skipping invoice ${invoice.invoice_number_formatted} - already voided/deleted`);
      continue;
    }

    const amountPaid = new Decimal(invoice.amount_paid || 0);
    const studentId = invoice.student_id;
    const benefactorId = invoice.benefactor_id;

    // Handle based on invoice status and payment amount
    // Check if PAID or if there were any payments made (partial payment scenario)
    if (invoice.status === "PAID" || amountPaid.greaterThan(0)) {
      // PAID or has payments: Create refund and credit note
      console.log(
        `Processing refund for ${invoice.status} invoice ${invoice.invoice_number_formatted} - amount: ${amountPaid}`
      );

      await prisma.$transaction(async tx => {
        // 1. Create refund credit transaction
        const refundTransaction = await tx.creditTransaction.create({
          data: {
            id: uuidv4(),
            type: "REFUND" as CreditTransactionType,
            amount: amountPaid,
            description: `Erstattung für stornierte Fahrstunde: ${cancelReason}`,
            date: new Date(),
            ...(studentId && { student: { connect: { id: studentId } } }),
            ...(benefactorId && { benefactor: { connect: { id: benefactorId } } }),
          },
        });

        // 2. Sync payer's financials from first principles
        if (benefactorId) {
          await syncBenefactorFinancials(benefactorId, tx);
          console.log(`💰 Synced financials for benefactor ${benefactorId} after refund`);
        } else if (studentId) {
          await syncStudentFinancials(studentId, tx);
          console.log(`💰 Synced financials for student ${studentId} after refund`);
        }

        // 3. Void the original invoice
        await tx.trainingInvoice.update({
          where: { id: invoiceId },
          data: {
            status: "VOID",
            voided_at: new Date(),
            void_reason: `Termin storniert: ${cancelReason}`,
          },
        });

        // 4. Create audit log for void
        await tx.invoiceAuditLog.create({
          data: {
            id: uuidv4(),
            TrainingInvoice: { connect: { id: invoiceId } },
            action: "VOIDED",
            field_changes: {
              status: { old: invoice.status, new: "VOID" },
              void_reason: { old: null, new: `Termin storniert: ${cancelReason}` },
              refund_amount: { old: null, new: amountPaid.toString() },
              refund_transaction_id: { old: null, new: refundTransaction.id },
            },
            performed_by: auditContext?.userId || cancelledBy,
            ip_address: auditContext?.ipAddress,
            user_agent: auditContext?.userAgent,
          },
        });

        // 5. Create Gutschrift (credit note) - this is done outside the transaction
        // because createGutschriftForRefund has its own transaction
        result.voidedInvoiceIds.push(invoiceId);
        result.refundAmount = result.refundAmount.plus(amountPaid);

        // Store transaction ID for Gutschrift creation
        (refundTransaction as any)._invoiceToLink = invoice;
      });

      // Create Gutschrift outside the main transaction (it has its own)
      try {
        // Create a dummy original transaction object for the Gutschrift
        const originalTransactionForGutschrift = {
          id: invoiceId,
          type: "DEDUCTION" as CreditTransactionType,
          amount: amountPaid,
          description: items.map(i => i.description).join(", ") || invoice.note,
          date: invoice.issue_date,
          student_id: studentId,
          benefactor_id: benefactorId,
        };

        // Find the refund transaction we just created
        const refundTransaction = await prisma.creditTransaction.findFirst({
          where: {
            type: "REFUND",
            amount: amountPaid,
            ...(studentId && { student_id: studentId }),
            ...(benefactorId && { benefactor_id: benefactorId }),
          },
          orderBy: { date: "desc" },
        });

        if (refundTransaction) {
          const gutschriftId = await createGutschriftForRefund(
            refundTransaction.id,
            originalTransactionForGutschrift,
            amountPaid,
            `Stornierung Fahrstunde: ${cancelReason}`,
            auditContext
          );

          result.creditNoteIds.push(gutschriftId);

          // Generate and store PDF
          await generateAndStoreGutschriftPDF(gutschriftId);
          console.log(`📄 Created Gutschrift ${gutschriftId} for refund`);
        }
      } catch (error) {
        console.error("Failed to create Gutschrift:", error);
        // Don't fail the cancellation if Gutschrift creation fails
        // The refund was already processed
      }
    } else if (invoice.status === "SENT" || invoice.status === "OVERDUE") {
      // SENT or OVERDUE (unpaid): Just void the invoice
      console.log(`Voiding unpaid invoice ${invoice.invoice_number_formatted}`);

      await prisma.$transaction(async tx => {
        await tx.trainingInvoice.update({
          where: { id: invoiceId },
          data: {
            status: "VOID",
            voided_at: new Date(),
            void_reason: `Termin storniert: ${cancelReason}`,
          },
        });

        await tx.invoiceAuditLog.create({
          data: {
            id: uuidv4(),
            TrainingInvoice: { connect: { id: invoiceId } },
            action: "VOIDED",
            field_changes: {
              status: { old: invoice.status, new: "VOID" },
              void_reason: { old: null, new: `Termin storniert: ${cancelReason}` },
            },
            performed_by: auditContext?.userId || cancelledBy,
            ip_address: auditContext?.ipAddress,
            user_agent: auditContext?.userAgent,
          },
        });
      });

      result.voidedInvoiceIds.push(invoiceId);
      console.log(`✅ Voided invoice ${invoice.invoice_number_formatted}`);
    } else if (invoice.status === "DRAFT") {
      // DRAFT: Soft delete (never sent to customer)
      console.log(`Deleting draft invoice ${invoice.invoice_number_formatted}`);

      await prisma.$transaction(async tx => {
        await tx.trainingInvoice.update({
          where: { id: invoiceId },
          data: { deleted_at: new Date() },
        });

        await tx.invoiceAuditLog.create({
          data: {
            id: uuidv4(),
            TrainingInvoice: { connect: { id: invoiceId } },
            action: "DELETED",
            field_changes: {
              deleted_at: { old: null, new: new Date().toISOString() },
              reason: { old: null, new: `Termin storniert: ${cancelReason}` },
            },
            performed_by: auditContext?.userId || cancelledBy,
            ip_address: auditContext?.ipAddress,
            user_agent: auditContext?.userAgent,
          },
        });
      });

      result.deletedInvoiceIds.push(invoiceId);
      console.log(`🗑️ Deleted draft invoice ${invoice.invoice_number_formatted}`);
    }
  }

  // Log summary
  console.log(`
📊 Cancellation refund processing complete for appointment ${appointmentId}:
   - Refund amount: ${result.refundAmount} €
   - Credit notes created: ${result.creditNoteIds.length}
   - Invoices voided: ${result.voidedInvoiceIds.length}
   - Drafts deleted: ${result.deletedInvoiceIds.length}
  `);

  return result;
}
