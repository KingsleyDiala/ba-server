/**
 * Appointment Invoice Service
 *
 * Handles automatic invoice generation when appointments are booked.
 * Supports immediate invoice creation with optional email delivery.
 */

import prisma from "../../../prismaClient.js";
import { v4 as uuidv4 } from "uuid";
import { Decimal } from "@prisma/client/runtime/library";
import { sendInvoiceEmail } from "../../email/invoiceEmailService.js";
import { getInvoicePDFService } from "./invoiceService.js";
import { serviceMessages } from "../../../utils/service-translation-helper.js";
import { NotFoundError } from "@/middleware/appError.js";

// German VAT rate
const TAX_RATE = new Decimal(0.19);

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

// Prisma transaction client type
type PrismaTransactionClient = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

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

  // Calculate totals
  const unitPrice = new Decimal(price_per_unit.toString());
  const quantity = units;
  const lineTotal = unitPrice.times(quantity);
  const lineTax = lineTotal.times(TAX_RATE);
  const subtotal = lineTotal;
  const taxAmount = lineTax;
  const totalAmount = subtotal.plus(taxAmount);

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

  // Build line item description based on billing timing
  const buildLineDescription = (): string => {
    const productName = product?.name || "Fahrstunde";
    if (description) {
      return description;
    }

    if (billing_timing === "IMMEDIATE" && lesson_date) {
      return `Vorauszahlung: ${productName} am ${formatDateForDescription(lesson_date)}`;
    } else if (billing_timing === "ON_COMPLETION" && completed_date) {
      return `${productName} (erbracht am ${formatDateForDescription(completed_date)})`;
    }
    return productName;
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
        tax_rate: TAX_RATE,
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
 * Void an invoice when an appointment is cancelled
 *
 * @param appointmentId - The appointment ID to find associated invoices
 * @param reason - Reason for voiding
 * @param auditContext - Audit trail context
 */
export async function voidAppointmentInvoice(
  appointmentId: string,
  reason: string,
  auditContext?: { userId?: string; ipAddress?: string; userAgent?: string }
): Promise<void> {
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

    if (!invoice || invoice.status === "VOID" || invoice.status === "PAID") {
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
