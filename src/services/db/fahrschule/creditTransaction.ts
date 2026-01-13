import { Decimal } from "@prisma/client/runtime/library";
import { BadRequestError, NotFoundError } from "@/middleware/appError.js";
import { serviceMessages } from "@/utils/service-translation-helper.js";
import prisma from "../../../prismaClient.js";
import { File, PaymentType, Prisma, InvoiceType } from "@prisma/client";
import { getInvoicePDFService, validateInvoice } from "./invoiceService.js";
import { getReceiptPDFService, formatGermanDate } from "./receiptService.js";
import { generateInvoiceNumber } from "./paymentService.js";
import { uploadFileService, updateFileService, deleteFileService } from "./files-service.js";
import dotenv from "dotenv";
import { env } from "@/config/env.js";
import { validateStudents } from "./students.js";
import { sendReceiptEmailService } from "./studentEmailService.js";
import { sendPushNotification, notificationTemplates } from "../../push-notification-service.js";
import {
  createPaymentReceivedNotification,
  formatGermanAmount,
} from "../../payment-notification-helper.js";
import { getCompanySettings } from "./companySettings.js";
import { logger } from "@/utils/logger.js";
import { createLedgerEntry, LedgerEntryType, LedgerReferenceType } from "./reconciliation/index.js";

// Centralized include object for credit transaction queries
const creditTransactionInclude: Prisma.CreditTransactionInclude = {
  student: true,
  benefactor: true,
  appointment: { include: { class: true, instructor: true } },
  payment_method: true,
  invoice: {
    include: {
      invoice_line_items: {
        orderBy: { created_at: "asc" },
      },
    },
  },
  // Include refund transactions to check if transaction is fully refunded
  other_CreditTransaction: {
    where: { type: "REFUND", deleted_at: null },
    select: { id: true, amount: true, type: true },
  },
};

dotenv.config();
import { validateTrainingAppointmentExist } from "./trainingAppointment.js";

// Get all credit transactions
async function getAllCreditTransactionsService() {
  const records = await prisma.creditTransaction.findMany({
    where: { deleted_at: null },
    include: creditTransactionInclude,
    orderBy: { created_at: "desc" },
  });
  return records;
}

// Get single credit transaction
async function getCreditTransactionService(id: string) {
  const record = await prisma.creditTransaction.findUnique({
    where: { id, deleted_at: null },
    include: creditTransactionInclude,
  });
  if (!record) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Credit transaction"));
  }
  return record;
}

// Create new credit transaction
async function createCreditTransactionService(data: CreditTransactionCreateInput) {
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

  if (data.student_id) {
    await validateStudents(data.student_id);
  }

  // Validate optional relations
  if (data.appointment_id) {
    await validateTrainingAppointmentExist(data.appointment_id);
  }
  if (data.payment_method_id) {
    await validatePaymentMethod(data.payment_method_id);
  }
  if (data.invoice_id) {
    await validateInvoice(data.invoice_id);
  }

  // Validate amount and type
  if (!data.amount || new Decimal(data.amount).equals(0)) {
    throw new BadRequestError(serviceMessages.validation.invalidValue("Amount"));
  }
  if (!["TOP_UP", "DEDUCTION", "ADJUSTMENT"].includes(data.type)) {
    throw new BadRequestError(serviceMessages.validation.invalidValue("transaction type"));
  }

  // Calculate amount with VAT for proper invoice totals
  const grossAmount = new Decimal(data.amount);
  const vatRate = new Decimal(0.19); // 19% German VAT
  const netAmount = grossAmount.dividedBy(new Decimal(1).plus(vatRate));
  const taxAmount = grossAmount.minus(netAmount);

  // Generate German-compliant receipt number (Quittung)
  const invoiceNumberData = await generateInvoiceNumber(InvoiceType.RECEIPT);

  // Prepare transaction data
  const transactionData: Prisma.CreditTransactionCreateInput = {
    amount: grossAmount,
    type: data.type,
    description: data.description,
    ...(data.student_id && { student: { connect: { id: data.student_id } } }),
    ...(data.benefactor_id && {
      benefactor: { connect: { id: data.benefactor_id } },
    }),
    ...(data.appointment_id && {
      appointment: { connect: { id: data.appointment_id } },
    }),
    ...(data.payment_method_id && {
      payment_method: { connect: { id: data.payment_method_id } },
    }),
    date: data.date,
    invoice: {
      create: {
        due_date: data.date,
        issue_date: data.date,
        delivery_date: new Date(data.date), // Leistungsdatum (§14 UStG)
        status: "PAID",
        payment_type: PaymentType.CREDIT,
        invoice_type: InvoiceType.RECEIPT, // Quittung for payment received
        // German-compliant receipt numbering
        invoice_prefix: invoiceNumberData.prefix,
        invoice_year: invoiceNumberData.year,
        invoice_sequence: invoiceNumberData.sequence,
        invoice_number_formatted: invoiceNumberData.formatted,
        // Invoice totals
        subtotal: netAmount,
        tax_amount: taxAmount,
        total_amount: grossAmount,
        amount_paid: grossAmount, // Already paid
        balance_due: new Decimal(0),
        paid_at: new Date(),
        ...(data.student_id && {
          student: { connect: { id: data.student_id } },
        }),
        ...(data.benefactor_id && {
          benefactor: { connect: { id: data.benefactor_id } },
        }),
        note: data.description,
        // Create line item for the receipt
        invoice_line_items: {
          create: {
            id: crypto.randomUUID(),
            description: data.description || "Guthaben-Aufladung",
            quantity: 1,
            unit_price: netAmount,
            tax_rate: vatRate,
            line_total: netAmount,
            line_tax: taxAmount,
          },
        },
      },
    },
  };

  // Calculate updates based on transaction type
  const amount = grossAmount;
  const isTopUp = data.type === "TOP_UP";
  const isDeduction = data.type === "DEDUCTION";

  let balanceUpdate: any = {};
  let entityUpdate: any = {};
  let entityWhere: any = {};
  let entityType: "student" | "benefactor";

  if (data.student_id) {
    // Fetch current student balance
    const student = await prisma.student.findUnique({
      where: { id: data.student_id },
      select: { balance: true },
    });
    let newBalance = new Decimal(student.balance);
    if (isTopUp) {
      newBalance = newBalance.plus(amount);
    } else if (isDeduction) {
      newBalance = newBalance.minus(amount);
    }
    balanceUpdate = {
      total: {
        increment: isTopUp ? amount : isDeduction ? amount.negated() : new Decimal(0),
      },
      balance: {
        increment: isTopUp ? amount : isDeduction ? amount.negated() : new Decimal(0),
      },
      to_pay: {
        set: newBalance.isNegative() ? newBalance.abs() : new Decimal(0),
      },
    };
    entityUpdate = balanceUpdate;
    entityWhere = { id: data.student_id };
    entityType = "student";
  } else if (data.benefactor_id) {
    // Fetch current benefactor balance
    const benefactor = await prisma.benefactor.findUnique({
      where: { id: data.benefactor_id },
      select: { balance: true },
    });
    let newBalance = new Decimal(benefactor.balance);
    if (isTopUp) {
      newBalance = newBalance.plus(amount);
    } else if (isDeduction) {
      newBalance = newBalance.minus(amount);
    }
    balanceUpdate = {
      balance: {
        increment: isTopUp ? amount : isDeduction ? amount.negated() : new Decimal(0),
      },
      total: {
        increment: isTopUp ? amount : isDeduction ? amount.negated() : new Decimal(0),
      },
      to_pay: {
        set: newBalance.isNegative() ? newBalance.abs() : new Decimal(0),
      },
    };
    entityUpdate = balanceUpdate;
    entityWhere = { id: data.benefactor_id };
    entityType = "benefactor";
  }

  // Create transaction, update entity, and create ledger entry atomically
  const transaction = await prisma.$transaction(async tx => {
    // Create the credit transaction
    const creditTx = await tx.creditTransaction.create({
      data: transactionData,
      include: creditTransactionInclude,
    });

    // Update entity balance
    if (entityType === "student") {
      await tx.student.update({ where: entityWhere, data: entityUpdate });
    } else {
      await tx.benefactor.update({ where: entityWhere, data: entityUpdate });
    }

    // Create ledger entry based on transaction type
    const entityId = data.student_id || data.benefactor_id;
    if (entityId) {
      let ledgerEntryType: LedgerEntryType;

      if (data.type === "TOP_UP") {
        // TOP_UP decreases debt (adds credit)
        ledgerEntryType = LedgerEntryType.CREDIT_TOP_UP;
      } else if (data.type === "DEDUCTION") {
        // DEDUCTION increases debt (removes credit)
        ledgerEntryType = LedgerEntryType.CREDIT_DEDUCTION;
      } else {
        // ADJUSTMENT - treat as credit adjustment (decreases debt)
        ledgerEntryType = LedgerEntryType.ADJUSTMENT_CREDIT;
      }

      await createLedgerEntry(
        {
          entityType,
          entityId,
          entryType: ledgerEntryType,
          amount: new Decimal(data.amount),
          referenceType: LedgerReferenceType.CREDIT_TRANSACTION,
          referenceId: creditTx.id,
          description:
            data.description ||
            `${data.type === "TOP_UP" ? "Guthaben-Aufladung" : data.type === "DEDUCTION" ? "Guthaben-Abzug" : "Anpassung"}`,
        },
        tx
      );
    }

    return creditTx;
  });

  // Generate Quittung PDF and upload to S3, then save file metadata and connect to receipt
  // CRITICAL: If this fails, we must rollback the transaction to maintain data integrity
  let generatedPdfBuffer: Buffer | null = null;
  if (transaction.invoice?.id) {
    try {
      generatedPdfBuffer = await getReceiptPDFService(transaction.invoice.id);
      const pdfBuffer = generatedPdfBuffer;
      // Use the formatted receipt number in the filename
      const receiptNumber = invoiceNumberData.formatted;
      const fileName = `Quittung-${receiptNumber}.pdf`;
      const file = {
        name: fileName,
        data: pdfBuffer,
        mimetype: "application/pdf",
        size: pdfBuffer.length,
      };
      const { fileRecord } = await uploadFileService({
        file,
        bucket: env.AWS_S3_PRIVATE_BUCKET_NAME,
      });
      // Connect file to invoice
      await prisma.trainingInvoice.update({
        where: { id: transaction.invoice.id },
        data: { file: { connect: { id: fileRecord.id } } },
      });
    } catch (pdfError) {
      // PDF generation failed - rollback the entire operation
      console.error("PDF generation failed, rolling back transaction:", pdfError);

      // Compensating transaction: reverse everything
      // First, get current balance to recalculate to_pay
      let newToPay = new Decimal(0);
      if (entityType === "student") {
        const student = await prisma.student.findUnique({
          where: entityWhere,
          select: { balance: true },
        });
        const newBalance = new Decimal(student?.balance || 0).minus(grossAmount);
        newToPay = newBalance.isNegative() ? newBalance.abs() : new Decimal(0);
      } else {
        const benefactor = await prisma.benefactor.findUnique({
          where: entityWhere,
          select: { balance: true },
        });
        const newBalance = new Decimal(benefactor?.balance || 0).minus(grossAmount);
        newToPay = newBalance.isNegative() ? newBalance.abs() : new Decimal(0);
      }

      // Perform the rollback
      const invoiceId = transaction.invoice?.id;
      await prisma.$transaction(async tx => {
        // Delete associated ledger entry first
        await tx.financialLedger.deleteMany({
          where: {
            reference_type: "CREDIT_TRANSACTION",
            reference_id: transaction.id,
          },
        });

        // First disconnect and delete the credit transaction
        await tx.creditTransaction.delete({ where: { id: transaction.id } });

        // Delete the invoice separately (CreditTransaction -> TrainingInvoice is a reference, not cascade)
        if (invoiceId) {
          // Delete associated line items first
          await tx.invoice_line_items.deleteMany({ where: { invoice_id: invoiceId } });
          // Delete audit logs
          await tx.invoiceAuditLog.deleteMany({ where: { invoice_id: invoiceId } });
          // Delete the invoice
          await tx.trainingInvoice.delete({ where: { id: invoiceId } });
        }

        // Reverse the balance update
        if (entityType === "student") {
          await tx.student.update({
            where: entityWhere,
            data: {
              total: { decrement: grossAmount },
              balance: { decrement: grossAmount },
              to_pay: { set: newToPay },
            },
          });
        } else {
          await tx.benefactor.update({
            where: entityWhere,
            data: {
              total: { decrement: grossAmount },
              balance: { decrement: grossAmount },
              to_pay: { set: newToPay },
            },
          });
        }
      });

      // Re-throw the error so the caller knows the operation failed
      throw new BadRequestError(
        `Transaction rolled back: PDF generation failed. ${pdfError instanceof Error ? pdfError.message : "Unknown error"}`
      );
    }

    // Send notifications after successful PDF generation (fire and forget)
    if (generatedPdfBuffer) {
      sendTopUpReceiptNotifications({
        transaction,
        invoiceNumberFormatted: invoiceNumberData.formatted,
        pdfBuffer: generatedPdfBuffer,
        entityType,
      }).catch(error => {
        logger.error(
          "Failed to send receipt notifications:",
          error instanceof Error ? error : { error }
        );
      });
    }
  }

  return transaction;
}

/**
 * Send all notifications for a top-up receipt (email, push, in-app)
 * This is a fire-and-forget operation - errors are logged but don't block the main flow
 */
async function sendTopUpReceiptNotifications(params: {
  transaction: any;
  invoiceNumberFormatted: string;
  pdfBuffer: Buffer;
  entityType: "student" | "benefactor";
}): Promise<void> {
  const { transaction, invoiceNumberFormatted, pdfBuffer, entityType } = params;

  // Get recipient's account ID, email, and name
  let accountId: string | null = null;
  let email: string | null = null;
  let firstName: string = "";
  let newBalance: Decimal = new Decimal(0);

  if (entityType === "student" && transaction.student_id) {
    const student = await prisma.student.findUnique({
      where: { id: transaction.student_id },
      select: {
        first_name: true,
        email: true,
        balance: true,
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
    newBalance = student?.balance || new Decimal(0);
  } else if (entityType === "benefactor" && transaction.benefactor_id) {
    // Benefactors don't have accounts in the system (no BENEFACTOR entity type)
    // They can still receive emails but not push/in-app notifications
    const benefactor = await prisma.benefactor.findUnique({
      where: { id: transaction.benefactor_id },
      select: {
        name: true,
        email: true,
        balance: true,
      },
    });
    accountId = null; // Benefactors don't have accounts
    email = benefactor?.email || null;
    firstName = benefactor?.name?.split(" ")[0] || "";
    newBalance = benefactor?.balance || new Decimal(0);
  }

  if (!accountId && !email) {
    logger.warn("Cannot send receipt notifications: no recipient found");
    return;
  }

  // Get company settings for branch name
  const companySettings = await getCompanySettings();
  const branchName = companySettings?.company_name || "Fahrschule";

  // Format amounts for display
  const amountFormatted = formatGermanAmount(Number(transaction.amount));
  const newBalanceFormatted = formatGermanAmount(Number(newBalance));
  const paymentMethodLabel = transaction.gateway_provider
    ? getPaymentMethodLabel(transaction.gateway_provider)
    : "Guthaben-Aufladung";

  // 1. Send email with PDF attachment
  if (email) {
    try {
      await sendReceiptEmailService({
        email,
        firstName,
        receiptNumber: invoiceNumberFormatted,
        amount: amountFormatted,
        paymentMethod: paymentMethodLabel,
        paymentDate: formatGermanDate(transaction.date ? new Date(transaction.date) : new Date()),
        newBalance: newBalanceFormatted,
        branchName,
        pdfBuffer,
      });
      logger.info(`📧 Receipt email sent to ${email} (${invoiceNumberFormatted})`);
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
  if (accountId && transaction.invoice?.id) {
    try {
      await createPaymentReceivedNotification({
        accountId,
        receiptId: transaction.invoice.id,
        receiptNumber: invoiceNumberFormatted,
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
 * Get German label for payment method
 */
function getPaymentMethodLabel(gateway: string): string {
  const labels: Record<string, string> = {
    CASH: "Barzahlung",
    CARD: "Kartenzahlung",
    BANK_TRANSFER: "Überweisung",
    ONLINE: "Online-Zahlung",
    CREDIT: "Guthaben",
  };
  return labels[gateway] || "Zahlung";
}

// Update credit transaction
async function updateCreditTransactionService(id: string, data: CreditTransactionUpdateInput) {
  // Check if transaction exists
  const exists = await checkCreditTransactionExist(id);
  if (!exists) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Credit transaction"));
  }

  // Validate optional relations
  if (data.payment_method_id) {
    await validatePaymentMethod(data.payment_method_id);
  }

  // Validate amount if provided
  if (data.amount !== undefined && new Decimal(data.amount).equals(0)) {
    throw new BadRequestError(serviceMessages.validation.invalidValue("Amount"));
  }

  // Calculate balance adjustment
  const current = await prisma.creditTransaction.findUnique({ where: { id } });
  const amountDifference =
    data.amount !== undefined && current?.amount !== undefined
      ? new Decimal(data.amount).minus(current.amount)
      : new Decimal(0);

  // Prepare transaction update data, only including provided fields
  const transactionUpdateData: Prisma.CreditTransactionUpdateInput = {};
  if (data.amount !== undefined) {
    transactionUpdateData.amount = new Decimal(data.amount);
  }
  if (data.description !== undefined) {
    transactionUpdateData.description = data.description;
  }
  if (data.date !== undefined) {
    transactionUpdateData.date = data.date;
  }
  if (data.payment_method_id !== undefined) {
    transactionUpdateData.payment_method = data.payment_method_id
      ? { connect: { id: data.payment_method_id } }
      : { disconnect: true };
  }
  if (data.student_id !== undefined) {
    transactionUpdateData.student = data.student_id
      ? { connect: { id: data.student_id } }
      : { disconnect: true };
  }
  if (data.benefactor_id !== undefined) {
    transactionUpdateData.benefactor = data.benefactor_id
      ? { connect: { id: data.benefactor_id } }
      : { disconnect: true };
  }

  // Prepare invoice update data, only including provided fields
  const invoiceUpdateData: Prisma.TrainingInvoiceUpdateInput = {};
  if (data.date !== undefined) {
    invoiceUpdateData.due_date = data.date;
    invoiceUpdateData.issue_date = data.date;
  }
  if (data.description !== undefined) {
    invoiceUpdateData.note = data.description;
  }

  // Calculate new VAT amounts if amount is being updated
  let newGrossAmount: Decimal | undefined;
  let newNetAmount: Decimal | undefined;
  let newTaxAmount: Decimal | undefined;
  if (data.amount !== undefined) {
    const vatRate = new Decimal(0.19); // 19% German VAT
    newGrossAmount = new Decimal(data.amount);
    newNetAmount = newGrossAmount.dividedBy(new Decimal(1).plus(vatRate));
    newTaxAmount = newGrossAmount.minus(newNetAmount);

    // Update invoice totals
    invoiceUpdateData.subtotal = newNetAmount;
    invoiceUpdateData.tax_amount = newTaxAmount;
    invoiceUpdateData.total_amount = newGrossAmount;
    invoiceUpdateData.amount_paid = newGrossAmount;
  }

  // Prepare entity update based on amount difference and transaction type
  let entityUpdate: any = {};
  let entityWhere: any = {};
  let entityType: "student" | "benefactor" | null = null;
  if (!amountDifference.equals(0) && current) {
    const isTopUp = current.type === "TOP_UP";
    const isDeduction = current.type === "DEDUCTION";
    if (current.student_id) {
      // Fetch current student balance
      const student = await prisma.student.findUnique({
        where: { id: current.student_id },
        select: { balance: true },
      });
      let newBalance = new Decimal(student.balance);
      // Apply the amount difference based on transaction type
      if (isTopUp) {
        newBalance = newBalance.plus(amountDifference);
      } else if (isDeduction) {
        newBalance = newBalance.minus(amountDifference);
      }
      entityUpdate = {
        total: {
          increment: isTopUp
            ? amountDifference
            : isDeduction
              ? amountDifference.negated()
              : new Decimal(0),
        },
        balance: {
          increment: isTopUp
            ? amountDifference
            : isDeduction
              ? amountDifference.negated()
              : new Decimal(0),
        },
        to_pay: {
          set: newBalance.isNegative() ? newBalance.abs() : new Decimal(0),
        },
      };
      entityWhere = { id: current.student_id };
      entityType = "student";
    } else if (current.benefactor_id) {
      // Fetch current benefactor balance
      const benefactor = await prisma.benefactor.findUnique({
        where: { id: current.benefactor_id },
        select: { balance: true },
      });
      let newBalance = new Decimal(benefactor.balance);
      // Apply the amount difference based on transaction type
      if (isTopUp) {
        newBalance = newBalance.plus(amountDifference);
      } else if (isDeduction) {
        newBalance = newBalance.minus(amountDifference);
      }
      entityUpdate = {
        balance: {
          increment: isTopUp
            ? amountDifference
            : isDeduction
              ? amountDifference.negated()
              : new Decimal(0),
        },
        total: {
          increment: isTopUp
            ? amountDifference
            : isDeduction
              ? amountDifference.negated()
              : new Decimal(0),
        },
        to_pay: {
          set: newBalance.isNegative() ? newBalance.abs() : new Decimal(0),
        },
      };
      entityWhere = { id: current.benefactor_id };
      entityType = "benefactor";
    }
  }

  // Update transaction, invoice, entity, and ledger atomically
  const updatedTransaction = await prisma.$transaction(async tx => {
    // Update the credit transaction
    const updated = await tx.creditTransaction.update({
      where: { id },
      data: {
        ...transactionUpdateData,
        invoice: Object.keys(invoiceUpdateData).length ? { update: invoiceUpdateData } : undefined,
      },
      include: creditTransactionInclude,
    });

    // Update entity balance if amount changed
    if (entityType && Object.keys(entityUpdate).length) {
      if (entityType === "student") {
        await tx.student.update({ where: entityWhere, data: entityUpdate });
      } else {
        await tx.benefactor.update({ where: entityWhere, data: entityUpdate });
      }

      // Create adjustment ledger entry for the amount difference
      if (!amountDifference.equals(0) && current) {
        const entityId = current.student_id || current.benefactor_id;
        if (entityId) {
          const isTopUp = current.type === "TOP_UP";
          const isDeduction = current.type === "DEDUCTION";

          // Determine ledger entry type based on transaction type and direction
          let ledgerEntryType: LedgerEntryType;
          if (amountDifference.greaterThan(0)) {
            // Amount increased
            if (isTopUp) {
              ledgerEntryType = LedgerEntryType.CREDIT_TOP_UP; // More credit added
            } else if (isDeduction) {
              ledgerEntryType = LedgerEntryType.CREDIT_DEDUCTION; // More deduction
            } else {
              ledgerEntryType = LedgerEntryType.ADJUSTMENT_CREDIT;
            }
          } else {
            // Amount decreased (difference is negative)
            if (isTopUp) {
              ledgerEntryType = LedgerEntryType.CREDIT_DEDUCTION; // Credit reduced
            } else if (isDeduction) {
              ledgerEntryType = LedgerEntryType.CREDIT_TOP_UP; // Deduction reduced
            } else {
              ledgerEntryType = LedgerEntryType.ADJUSTMENT_DEBIT;
            }
          }

          await createLedgerEntry(
            {
              entityType,
              entityId,
              entryType: ledgerEntryType,
              amount: amountDifference.abs(),
              referenceType: LedgerReferenceType.ADJUSTMENT,
              referenceId: id,
              description: `Anpassung Transaktion: ${current.description || "Betrag geändert"} (${amountDifference.greaterThan(0) ? "+" : ""}${amountDifference.toFixed(2)}€)`,
            },
            tx
          );
        }
      }
    }

    return updated;
  });

  // Update line item if description or amount changed
  if (
    updatedTransaction.invoice?.id &&
    (data.description !== undefined || data.amount !== undefined)
  ) {
    // Find the first line item for this invoice
    const lineItem = await prisma.invoice_line_items.findFirst({
      where: { invoice_id: updatedTransaction.invoice.id },
    });

    if (lineItem) {
      const vatRate = new Decimal(0.19);
      const lineItemUpdate: Prisma.invoice_line_itemsUpdateInput = {};

      if (data.description !== undefined) {
        lineItemUpdate.description = data.description || "Guthaben-Aufladung";
      }

      if (newNetAmount !== undefined && newTaxAmount !== undefined) {
        lineItemUpdate.unit_price = newNetAmount;
        lineItemUpdate.line_total = newNetAmount;
        lineItemUpdate.line_tax = newTaxAmount;
        lineItemUpdate.tax_rate = vatRate;
      }

      await prisma.invoice_line_items.update({
        where: { id: lineItem.id },
        data: lineItemUpdate,
      });
    } else if (data.description !== undefined || data.amount !== undefined) {
      // Create line item if it doesn't exist (for backwards compatibility)
      const vatRate = new Decimal(0.19);
      const grossAmount = newGrossAmount || new Decimal(current?.amount || 0);
      const netAmount = newNetAmount || grossAmount.dividedBy(new Decimal(1).plus(vatRate));
      const taxAmount = newTaxAmount || grossAmount.minus(netAmount);

      await prisma.invoice_line_items.create({
        data: {
          id: crypto.randomUUID(),
          TrainingInvoice: { connect: { id: updatedTransaction.invoice.id } },
          description: data.description || current?.description || "Guthaben-Aufladung",
          quantity: 1,
          unit_price: netAmount,
          tax_rate: vatRate,
          line_total: netAmount,
          line_tax: taxAmount,
        },
      });
    }
  }

  // Regenerate PDF and upload to S3, then update file metadata
  // Use appropriate service based on invoice type (RECEIPT = Quittung, others = Rechnung)
  if (updatedTransaction.invoice?.id) {
    const invoice = await prisma.trainingInvoice.findUnique({
      where: { id: updatedTransaction.invoice.id },
      select: { file_id: true, invoice_type: true, invoice_number_formatted: true },
    });

    const isReceipt = invoice?.invoice_type === InvoiceType.RECEIPT;
    const pdfBuffer = isReceipt
      ? await getReceiptPDFService(updatedTransaction.invoice.id)
      : await getInvoicePDFService(updatedTransaction.invoice.id);
    const docNumber = invoice?.invoice_number_formatted || updatedTransaction.invoice.id;
    const fileName = isReceipt ? `Quittung-${docNumber}.pdf` : `Rechnung-${docNumber}.pdf`;
    const file = {
      name: fileName,
      data: pdfBuffer,
      mimetype: "application/pdf",
      size: pdfBuffer.length,
    };
    let fileRecord: File;
    if (invoice?.file_id) {
      // Update the existing file on S3 and DB
      ({ fileRecord } = await updateFileService({
        fileId: invoice.file_id,
        file,
        bucket: env.AWS_S3_PRIVATE_BUCKET_NAME,
      }));
    } else {
      // No file yet, upload new file and connect
      ({ fileRecord } = await uploadFileService({
        file,
        bucket: env.AWS_S3_PRIVATE_BUCKET_NAME,
      }));
      await prisma.trainingInvoice.update({
        where: { id: updatedTransaction.invoice.id },
        data: { file: { connect: { id: fileRecord.id } } },
      });
    }
  }

  return updatedTransaction;
}

// Delete credit transactions
async function deleteCreditTransactionsService(ids: string[]): Promise<boolean> {
  if (!ids?.length) {
    throw new BadRequestError(serviceMessages.validation.fieldRequired("transaction IDs"));
  }

  // Validate all IDs
  for (const id of ids) {
    const exists = await checkCreditTransactionExist(id);
    if (!exists) {
      throw new NotFoundError(serviceMessages.validation.recordNotFound("Credit transaction"));
    }
  }

  // Delete transactions, ledger entries, and adjust balances atomically
  await prisma.$transaction(async tx => {
    for (const id of ids) {
      const transaction = await tx.creditTransaction.findUnique({
        where: { id },
        include: { invoice: { include: { file: true } } },
      });
      // Delete associated file if exists (before transaction is deleted)
      if (transaction?.invoice?.file) {
        await deleteFileService(transaction.invoice.file.id, tx);
      }
      // Delete associated ledger entries
      await tx.financialLedger.deleteMany({
        where: {
          reference_type: "CREDIT_TRANSACTION",
          reference_id: id,
        },
      });
      // Also delete any adjustment ledger entries referencing this transaction
      await tx.financialLedger.deleteMany({
        where: {
          reference_type: "ADJUSTMENT",
          reference_id: id,
        },
      });
      await tx.creditTransaction.delete({ where: { id } });
      const isTopUp = transaction.type === "TOP_UP";
      const isDeduction = transaction.type === "DEDUCTION";
      const amount = transaction.amount;
      const balanceUpdate = {
        total: {
          decrement: isTopUp ? amount : isDeduction ? amount.negated() : new Decimal(0),
        },
        balance: {
          decrement: isTopUp ? amount : isDeduction ? amount.negated() : new Decimal(0),
        },
        to_pay: {
          // recalculate to_pay after balance update
          // will be set below
        },
      };
      if (transaction.student_id) {
        // Fetch new balance after decrement
        const student = await tx.student.findUnique({
          where: { id: transaction.student_id },
          select: { balance: true },
        });
        const newBalance = new Decimal(student.balance).minus(
          isTopUp ? amount : isDeduction ? amount.negated() : new Decimal(0)
        );
        await tx.student.update({
          where: { id: transaction.student_id },
          data: {
            ...balanceUpdate,
            to_pay: {
              set: newBalance.isNegative() ? newBalance.abs() : new Decimal(0),
            },
          },
        });
      } else if (transaction.benefactor_id) {
        // Fetch new balance after decrement
        const benefactor = await tx.benefactor.findUnique({
          where: { id: transaction.benefactor_id },
          select: { balance: true },
        });
        const newBalance = new Decimal(benefactor.balance).minus(
          isTopUp ? amount : isDeduction ? amount.negated() : new Decimal(0)
        );
        await tx.benefactor.update({
          where: { id: transaction.benefactor_id },
          data: {
            balance: balanceUpdate.balance,
            total: balanceUpdate.total,
            to_pay: {
              set: newBalance.isNegative() ? newBalance.abs() : new Decimal(0),
            },
          },
        });
      }
    }
  });

  return true;
}

// Check if credit transaction exists
async function checkCreditTransactionExist(id: string): Promise<boolean> {
  const record = await prisma.creditTransaction.findUnique({
    where: { id, deleted_at: null },
  });
  return !!record;
}

async function validateCreditTransaction(ids: string | string[]): Promise<void> {
  if (!ids) {
    throw new BadRequestError(serviceMessages.validation.fieldRequired("transaction ID"));
  }

  if (Array.isArray(ids)) {
    const records = await prisma.creditTransaction.findMany({
      where: {
        id: { in: ids },
        deleted_at: null,
      },
      select: { id: true },
    });

    // Check that all ids are valid
    if (records.length < ids.length) {
      // Extract missing ids
      const transaction = records.map(x => x.id);
      const invalidIds = ids.filter(id => !transaction.includes(id));

      if (invalidIds.length > 0) {
        throw new NotFoundError(
          serviceMessages.validation.invalidIds("credit transaction", invalidIds.join(", "))
        );
      }
    }
  } else {
    const record = await prisma.creditTransaction.findUnique({
      where: { id: ids },
    });

    if (!record) {
      throw new NotFoundError(serviceMessages.validation.recordNotFound("Credit transaction"));
    }
  }
}

// Validate payment method
async function validatePaymentMethod(id: string): Promise<void> {
  const record = await prisma.studentPaymentMethod.findUnique({
    where: { id, deleted_at: null },
  });
  if (!record) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Payment method"));
  }
}

export {
  getAllCreditTransactionsService,
  getCreditTransactionService,
  createCreditTransactionService,
  updateCreditTransactionService,
  deleteCreditTransactionsService,
  checkCreditTransactionExist,
  validateCreditTransaction,
};

export type CreditTransactionCreateInput = {
  student_id?: string;
  benefactor_id?: string;
  amount: Decimal | number;
  type: "TOP_UP" | "DEDUCTION" | "ADJUSTMENT";
  description?: string;
  appointment_id?: string;
  payment_method_id?: string;
  invoice_id?: string;
  date: string;
};

export type CreditTransactionUpdateInput = {
  amount?: Decimal | number;
  description?: string;
  payment_method_id?: string;
  date: string;
  student_id?: string;
  benefactor_id?: string;
};
