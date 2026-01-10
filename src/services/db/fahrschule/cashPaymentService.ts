import { Decimal } from "@prisma/client/runtime/library";
import { BadRequestError, NotFoundError } from "@/middleware/appError.js";
import { serviceMessages } from "@/utils/service-translation-helper.js";
import prisma from "../../../prismaClient.js";
import { PaymentType, InvoiceType, Prisma } from "@prisma/client";
import { v4 as uuidv4 } from "uuid";
import { generateInvoiceNumber, TAX_RATE } from "./paymentService.js";
import { generateAndStoreReceiptPDF, formatGermanDate } from "./receiptService.js";
import { validateStudents } from "./students.js";
import { clearBookingRestrictionService } from "./paymentReminderService.js";
import { sendReceiptEmailService } from "./studentEmailService.js";
import { sendPushNotification, notificationTemplates } from "../../push-notification-service.js";
import {
  createPaymentReceivedNotification,
  formatGermanAmount,
} from "../../payment-notification-helper.js";
import { logger } from "@/utils/logger.js";
import { getCompanySettings } from "./companySettings.js";

/**
 * Payment methods for cash/in-person payments
 */
export type CashPaymentMethod = "CASH" | "CARD" | "BANK_TRANSFER";

/**
 * German labels for payment methods
 */
export const PAYMENT_METHOD_LABELS: Record<CashPaymentMethod, string> = {
  CASH: "Barzahlung",
  CARD: "Kartenzahlung",
  BANK_TRANSFER: "Überweisung",
};

/**
 * Input for recording a cash payment
 */
export interface RecordCashPaymentInput {
  student_id?: string;
  benefactor_id?: string;
  amount: Decimal | number;
  payment_method: CashPaymentMethod;
  description?: string;
  received_by?: string; // Staff member who received payment (account ID)
  notes?: string;
  transaction_reference?: string; // External reference (e.g., card terminal transaction ID)
}

/**
 * Result of recording a cash payment
 */
export interface CashPaymentResult {
  transaction: any; // CreditTransaction with relations
  receipt: any; // TrainingInvoice (RECEIPT type)
  student_balance: Decimal;
}

/**
 * Record a cash/card/bank transfer payment received at the driving school
 * This creates:
 * 1. A credit transaction (TOP_UP) to increase student/benefactor balance
 * 2. A Quittung (receipt) to confirm payment received
 * 3. Generates and stores PDF for the receipt
 *
 * @param data Payment details
 * @param auditContext Optional audit context (userId, ipAddress, userAgent)
 * @returns Transaction, receipt, and updated balance
 */
export async function recordCashPaymentService(
  data: RecordCashPaymentInput,
  auditContext?: { userId?: string; ipAddress?: string; userAgent?: string }
): Promise<CashPaymentResult> {
  // Validate that exactly one of student_id or benefactor_id is present
  if (!data.student_id && !data.benefactor_id) {
    throw new BadRequestError(
      serviceMessages.validation.fieldsRequired("student_id or benefactor_id")
    );
  }
  if (data.student_id && data.benefactor_id) {
    throw new BadRequestError(
      serviceMessages.validation.invalidValue("student_id and benefactor_id")
    );
  }

  // Validate student exists
  if (data.student_id) {
    await validateStudents(data.student_id);
  }

  // Validate benefactor exists
  if (data.benefactor_id) {
    const benefactor = await prisma.benefactor.findUnique({
      where: { id: data.benefactor_id, deleted_at: null },
    });
    if (!benefactor) {
      throw new NotFoundError(serviceMessages.validation.recordNotFound("Benefactor"));
    }
  }

  const grossAmount = new Decimal(data.amount);
  if (grossAmount.lessThanOrEqualTo(0)) {
    throw new BadRequestError(serviceMessages.validation.invalidValue("Amount"));
  }

  // Calculate VAT breakdown
  const netAmount = grossAmount.dividedBy(new Decimal(1).plus(TAX_RATE));
  const taxAmount = grossAmount.minus(netAmount);

  // Generate receipt number
  const receiptNumberData = await generateInvoiceNumber(InvoiceType.RECEIPT);

  // Build description
  const paymentMethodLabel = PAYMENT_METHOD_LABELS[data.payment_method];
  const description = data.description || `${paymentMethodLabel} - Guthaben-Aufladung`;

  const result = await prisma.$transaction(async tx => {
    // Create the receipt (RECEIPT type invoice)
    const receipt = await tx.trainingInvoice.create({
      data: {
        ...(data.student_id && { student: { connect: { id: data.student_id } } }),
        ...(data.benefactor_id && { benefactor: { connect: { id: data.benefactor_id } } }),
        invoice_prefix: receiptNumberData.prefix,
        invoice_year: receiptNumberData.year,
        invoice_sequence: receiptNumberData.sequence,
        invoice_number_formatted: receiptNumberData.formatted,
        invoice_type: InvoiceType.RECEIPT,
        issue_date: new Date(),
        due_date: new Date(),
        delivery_date: new Date(), // Leistungsdatum (§14 UStG)
        subtotal: netAmount,
        tax_amount: taxAmount,
        total_amount: grossAmount,
        amount_paid: grossAmount,
        balance_due: new Decimal(0),
        status: "PAID",
        paid_at: new Date(),
        payment_type: PaymentType.CREDIT,
        note: data.notes || description,
      },
    });

    // Create line item for the receipt
    await tx.invoice_line_items.create({
      data: {
        id: uuidv4(),
        TrainingInvoice: { connect: { id: receipt.id } },
        description: description,
        quantity: 1,
        unit_price: netAmount,
        tax_rate: TAX_RATE,
        line_total: netAmount,
        line_tax: taxAmount,
      },
    });

    // Create the credit transaction
    const transaction = await tx.creditTransaction.create({
      data: {
        ...(data.student_id && { student: { connect: { id: data.student_id } } }),
        ...(data.benefactor_id && { benefactor: { connect: { id: data.benefactor_id } } }),
        invoice: { connect: { id: receipt.id } },
        type: "TOP_UP",
        amount: grossAmount,
        description: description,
        gateway_provider: data.payment_method, // Store payment method as gateway_provider
        gateway_reference: data.transaction_reference,
        date: new Date(),
      },
      include: {
        student: true,
        benefactor: true,
        invoice: true,
      },
    });

    // Update balance
    let newBalance: Decimal;
    if (data.student_id) {
      const updatedStudent = await tx.student.update({
        where: { id: data.student_id },
        data: {
          balance: { increment: grossAmount },
          total: { increment: grossAmount },
          last_transaction_at: new Date(),
        },
        select: { balance: true },
      });
      newBalance = updatedStudent.balance;
    } else {
      const updatedBenefactor = await tx.benefactor.update({
        where: { id: data.benefactor_id },
        data: {
          balance: { increment: grossAmount },
          total: { increment: grossAmount },
        },
        select: { balance: true },
      });
      newBalance = updatedBenefactor.balance;
    }

    // Create audit log
    await tx.invoiceAuditLog.create({
      data: {
        id: uuidv4(),
        TrainingInvoice: { connect: { id: receipt.id } },
        action: "CREATED",
        performed_by: auditContext?.userId || data.received_by,
        ip_address: auditContext?.ipAddress,
        user_agent: auditContext?.userAgent,
        field_changes: {
          type: { old: null, new: "RECEIPT" },
          payment_method: { old: null, new: data.payment_method },
          amount: { old: null, new: grossAmount.toString() },
          received_by: { old: null, new: data.received_by },
        },
      },
    });

    return { transaction, receipt, newBalance };
  });

  // Generate and store receipt PDF (outside transaction to avoid long locks)
  let pdfBuffer: Buffer | null = null;
  try {
    pdfBuffer = await generateAndStoreReceiptPDF(result.receipt.id);
  } catch (error) {
    // Log error but don't fail the payment - PDF can be regenerated later
    logger.error("Failed to generate receipt PDF:", error instanceof Error ? error : { error });
  }

  // Clear booking restriction if applicable
  if (data.student_id) {
    await clearBookingRestrictionService(data.student_id);
  }

  // Send notifications (email, push, in-app) - fire and forget to not block response
  sendReceiptNotifications({
    transaction: result.transaction,
    receipt: result.receipt,
    newBalance: result.newBalance,
    paymentMethod: data.payment_method,
    pdfBuffer,
  }).catch(error => {
    logger.error(
      "Failed to send receipt notifications:",
      error instanceof Error ? error : { error }
    );
  });

  return {
    transaction: result.transaction,
    receipt: result.receipt,
    student_balance: result.newBalance,
  };
}

/**
 * Send all notifications for a receipt (email, push, in-app)
 * This is a fire-and-forget operation - errors are logged but don't block the main flow
 */
async function sendReceiptNotifications(params: {
  transaction: any;
  receipt: any;
  newBalance: Decimal;
  paymentMethod: CashPaymentMethod;
  pdfBuffer: Buffer | null;
}): Promise<void> {
  const { transaction, receipt, newBalance, paymentMethod, pdfBuffer } = params;

  // Determine if this is a student or benefactor payment
  const isStudentPayment = !!transaction.student_id;
  const recipient = isStudentPayment ? transaction.student : transaction.benefactor;

  if (!recipient) {
    logger.warn("Cannot send receipt notifications: no recipient found");
    return;
  }

  // Get recipient's account ID for push/in-app notifications
  // For students, account is linked via account relation
  // For benefactors, we need to look up the account
  let accountId: string | null = null;
  let email: string | null = null;
  let firstName: string = "";

  if (isStudentPayment) {
    const student = await prisma.student.findUnique({
      where: { id: transaction.student_id },
      select: {
        first_name: true,
        email: true,
      },
    });
    // Look up account by entity_type and entity_id
    const account = await prisma.account.findFirst({
      where: {
        entity_type: "STUDENT",
        entity_id: transaction.student_id,
        is_active: true,
      },
      select: { id: true, email: true },
    });
    accountId = account?.id || null;
    email = account?.email || student?.email || null;
    firstName = student?.first_name || "";
  } else {
    // Benefactors don't have accounts in the system (no BENEFACTOR entity type)
    // They can still receive emails but not push/in-app notifications
    const benefactor = await prisma.benefactor.findUnique({
      where: { id: transaction.benefactor_id },
      select: {
        name: true,
        email: true,
      },
    });
    accountId = null; // Benefactors don't have accounts
    email = benefactor?.email || null;
    firstName = benefactor?.name?.split(" ")[0] || "";
  }

  // Get company settings for branch name
  const companySettings = await getCompanySettings();
  const branchName = companySettings?.company_name || "Fahrschule";

  // Format amounts for display
  const amountFormatted = formatGermanAmount(Number(receipt.total_amount));
  const newBalanceFormatted = formatGermanAmount(Number(newBalance));
  const paymentMethodLabel = PAYMENT_METHOD_LABELS[paymentMethod];

  // 1. Send email with PDF attachment
  if (email && pdfBuffer) {
    try {
      await sendReceiptEmailService({
        email,
        firstName,
        receiptNumber: receipt.invoice_number_formatted,
        amount: amountFormatted,
        paymentMethod: paymentMethodLabel,
        paymentDate: formatGermanDate(receipt.issue_date),
        newBalance: newBalanceFormatted,
        branchName,
        pdfBuffer,
      });
      logger.info(`📧 Receipt email sent to ${email} (${receipt.invoice_number_formatted})`);
    } catch (error) {
      logger.error("Failed to send receipt email:", error instanceof Error ? error : { error });
    }
  }

  // 2. Send push notification
  if (accountId) {
    try {
      await sendPushNotification(
        accountId,
        notificationTemplates.paymentReceived(amountFormatted, newBalanceFormatted)
      );
      logger.info(`📱 Receipt push notification sent to account ${accountId}`);
    } catch (error) {
      logger.error(
        "Failed to send receipt push notification:",
        error instanceof Error ? error : { error }
      );
    }
  }

  // 3. Create in-app notification
  if (accountId) {
    try {
      await createPaymentReceivedNotification({
        accountId,
        receiptId: receipt.id,
        receiptNumber: receipt.invoice_number_formatted,
        amount: amountFormatted,
        newBalance: newBalanceFormatted,
        paymentMethod: paymentMethodLabel,
      });
      logger.info(`🔔 Receipt in-app notification created for account ${accountId}`);
    } catch (error) {
      logger.error(
        "Failed to create receipt in-app notification:",
        error instanceof Error ? error : { error }
      );
    }
  }
}

/**
 * Get all cash payments for a student
 */
export async function getStudentCashPaymentsService(
  studentId: string,
  options?: {
    startDate?: Date;
    endDate?: Date;
    payment_method?: CashPaymentMethod;
    limit?: number;
    offset?: number;
  }
) {
  const where: Prisma.CreditTransactionWhereInput = {
    student_id: studentId,
    type: "TOP_UP",
    gateway_provider: options?.payment_method
      ? { equals: options.payment_method }
      : { in: ["CASH", "CARD", "BANK_TRANSFER"] },
    ...(options?.startDate && { created_at: { gte: options.startDate } }),
    ...(options?.endDate && { created_at: { lte: options.endDate } }),
  };

  const [transactions, total] = await Promise.all([
    prisma.creditTransaction.findMany({
      where,
      include: {
        invoice: true,
        student: true,
      },
      orderBy: { created_at: "desc" },
      take: options?.limit ?? 50,
      skip: options?.offset ?? 0,
    }),
    prisma.creditTransaction.count({ where }),
  ]);

  return { transactions, total };
}

export { PAYMENT_METHOD_LABELS as CashPaymentMethodLabels };
