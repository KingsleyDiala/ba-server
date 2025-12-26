import { Decimal } from "@prisma/client/runtime/library";
import { v4 as uuidv4 } from "uuid";
import { NotFoundError } from "@/middleware/appError.js";
import { serviceMessages } from "@/utils/service-translation-helper.js";
import prisma from "../../../prismaClient.js";
import { Prisma, ReminderType } from "@prisma/client";
import {
  sendPaymentReminderEmail,
  isConfigured as isEmailConfigured,
} from "@/services/email/invoiceEmailService.js";

/**
 * Payment Reminder Service
 * Manages payment reminders and overdue notifications
 */

const reminderInclude: Prisma.payment_remindersInclude = {
  TrainingInvoice: {
    include: { student: true },
  },
  Student: true,
};

/**
 * Reminder schedule in days after invoice due date
 */
const REMINDER_SCHEDULE: { type: ReminderType; daysAfterDue: number }[] = [
  { type: "FIRST_REMINDER", daysAfterDue: 7 },
  { type: "SECOND_REMINDER", daysAfterDue: 14 },
  { type: "THIRD_REMINDER", daysAfterDue: 21 },
  { type: "FINAL_NOTICE", daysAfterDue: 30 },
];

async function getPaymentRemindersService(invoiceId: string) {
  return prisma.payment_reminders.findMany({
    where: { invoice_id: invoiceId },
    include: reminderInclude,
    orderBy: { sent_at: "desc" },
  });
}

async function getPaymentReminderService(id: string) {
  const reminder = await prisma.payment_reminders.findUnique({
    where: { id },
    include: reminderInclude,
  });
  if (!reminder) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Payment reminder"));
  }
  return reminder;
}

async function createPaymentReminderService(data: PaymentReminderCreateInput) {
  const invoice = await prisma.trainingInvoice.findUnique({
    where: { id: data.invoice_id },
    include: { student: true },
  });
  if (!invoice) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Invoice"));
  }

  const reminder = await prisma.payment_reminders.create({
    data: {
      id: uuidv4(),
      TrainingInvoice: { connect: { id: data.invoice_id } },
      ...(data.student_id && { Student: { connect: { id: data.student_id } } }),
      ...(data.benefactor_id && { benefactor_id: data.benefactor_id }),
      reminder_type: data.reminder_type,
      sent_at: data.sent_at || new Date(),
      sent_to_email: data.sent_to_email || invoice.student?.email || "unknown@email.com",
      email_sent: data.email_sent ?? false,
      email_error: data.email_error,
      booking_restricted: data.booking_restricted ?? false,
    },
    include: reminderInclude,
  });

  return reminder;
}

async function updatePaymentReminderService(id: string, data: PaymentReminderUpdateInput) {
  const existing = await prisma.payment_reminders.findUnique({ where: { id } });
  if (!existing) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Payment reminder"));
  }

  const reminder = await prisma.payment_reminders.update({
    where: { id },
    data: {
      ...(data.email_sent !== undefined && { email_sent: data.email_sent }),
      ...(data.email_error !== undefined && { email_error: data.email_error }),
      ...(data.booking_restricted !== undefined && { booking_restricted: data.booking_restricted }),
      ...(data.restriction_applied_at !== undefined && {
        restriction_applied_at: data.restriction_applied_at,
      }),
      ...(data.restriction_lifted_at !== undefined && {
        restriction_lifted_at: data.restriction_lifted_at,
      }),
    },
    include: reminderInclude,
  });

  return reminder;
}

/**
 * Find overdue invoices that need reminders
 */
async function getOverdueInvoicesNeedingRemindersService(branchId?: string) {
  const now = new Date();

  // Find invoices with balance due and past due date
  // Note: TrainingInvoice doesn't have branch_id directly, filter via student
  const overdueInvoices = await prisma.trainingInvoice.findMany({
    where: {
      balance_due: { gt: new Decimal(0) },
      due_date: { lt: now },
      status: { in: ["SENT", "OVERDUE"] },
      ...(branchId && { student: { branch_id: branchId } }),
    },
    include: {
      student: true,
      payment_reminders: { orderBy: { sent_at: "desc" } },
    },
    orderBy: { due_date: "asc" },
  });

  const result: OverdueInvoiceWithNextReminder[] = [];

  for (const invoice of overdueInvoices) {
    const daysPastDue = Math.floor(
      (now.getTime() - invoice.due_date.getTime()) / (1000 * 60 * 60 * 24)
    );

    // Find the next reminder type based on days past due and already sent reminders
    const sentReminderTypes = invoice.payment_reminders.map(r => r.reminder_type);
    const nextReminder = REMINDER_SCHEDULE.find(
      r => daysPastDue >= r.daysAfterDue && !sentReminderTypes.includes(r.type)
    );

    if (nextReminder) {
      result.push({
        invoice,
        daysPastDue,
        nextReminderType: nextReminder.type,
        shouldRestrictBooking: nextReminder.type === "FINAL_NOTICE",
      });
    }
  }

  return result;
}

/**
 * Process and send payment reminders
 */
async function processPaymentRemindersService(
  branchId?: string
): Promise<PaymentReminderProcessResult> {
  const overdueInvoices = await getOverdueInvoicesNeedingRemindersService(branchId);
  const results: PaymentReminderProcessResult = {
    processed: 0,
    remindersCreated: 0,
    emailsSent: 0,
    bookingsRestricted: 0,
    errors: [],
  };

  for (const item of overdueInvoices) {
    try {
      const { invoice, nextReminderType, shouldRestrictBooking } = item;

      // Create the reminder record
      const reminder = await createPaymentReminderService({
        invoice_id: invoice.id,
        student_id: invoice.student_id || undefined,
        reminder_type: nextReminderType,
        sent_to_email: invoice.student?.email || undefined,
        email_sent: false, // Will be updated after email is sent
        booking_restricted: shouldRestrictBooking,
      });

      results.remindersCreated++;

      // Send email if configured
      if (isEmailConfigured()) {
        try {
          const emailResult = await sendPaymentReminderEmail(invoice.id, nextReminderType);
          if (emailResult.success) {
            await updatePaymentReminderService(reminder.id, {
              email_sent: true,
              email_error: null,
            });
            results.emailsSent++;
          } else {
            await updatePaymentReminderService(reminder.id, {
              email_sent: false,
              email_error: emailResult.error || "Unknown email error",
            });
          }
        } catch (emailError) {
          const errorMessage =
            emailError instanceof Error ? emailError.message : "Email sending failed";
          await updatePaymentReminderService(reminder.id, {
            email_sent: false,
            email_error: errorMessage,
          });
          console.error(`Failed to send reminder email for invoice ${invoice.id}:`, errorMessage);
        }
      }

      // Restrict booking if final notice
      if (shouldRestrictBooking && invoice.student_id) {
        await prisma.student.update({
          where: { id: invoice.student_id },
          data: {
            booking_restricted: true,
            restriction_reason: `Overdue invoice ${invoice.invoice_number} - Final notice sent`,
          },
        });
        results.bookingsRestricted++;
      }

      results.processed++;
    } catch (error) {
      results.errors.push({
        invoiceId: item.invoice.id,
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }

  return results;
}

/**
 * Clear booking restriction for a student after payment
 */
async function clearBookingRestrictionService(studentId: string) {
  const student = await prisma.student.findUnique({ where: { id: studentId } });
  if (!student) {
    throw new NotFoundError(serviceMessages.validation.recordNotFound("Student"));
  }

  // Check if student has any remaining overdue invoices
  const overdueInvoices = await prisma.trainingInvoice.count({
    where: {
      student_id: studentId,
      balance_due: { gt: new Decimal(0) },
      due_date: { lt: new Date() },
    },
  });

  if (overdueInvoices === 0) {
    await prisma.student.update({
      where: { id: studentId },
      data: {
        booking_restricted: false,
        restriction_reason: null,
      },
    });
    return true;
  }

  return false;
}

export {
  getPaymentRemindersService,
  getPaymentReminderService,
  createPaymentReminderService,
  updatePaymentReminderService,
  getOverdueInvoicesNeedingRemindersService,
  processPaymentRemindersService,
  clearBookingRestrictionService,
  REMINDER_SCHEDULE,
};

export type PaymentReminderCreateInput = {
  invoice_id: string;
  student_id?: string;
  benefactor_id?: string;
  reminder_type: ReminderType;
  sent_at?: Date;
  sent_to_email?: string;
  email_sent?: boolean;
  email_error?: string;
  booking_restricted?: boolean;
};

export type PaymentReminderUpdateInput = {
  email_sent?: boolean;
  email_error?: string | null;
  booking_restricted?: boolean;
  restriction_applied_at?: Date | null;
  restriction_lifted_at?: Date | null;
};

type InvoiceWithReminders = Awaited<ReturnType<typeof prisma.trainingInvoice.findFirst>> & {
  student: Awaited<ReturnType<typeof prisma.student.findFirst>> | null;
  payment_reminders: Awaited<ReturnType<typeof prisma.payment_reminders.findMany>>;
};

export type OverdueInvoiceWithNextReminder = {
  invoice: InvoiceWithReminders;
  daysPastDue: number;
  nextReminderType: ReminderType;
  shouldRestrictBooking: boolean;
};

export type PaymentReminderProcessResult = {
  processed: number;
  remindersCreated: number;
  emailsSent: number;
  bookingsRestricted: number;
  errors: { invoiceId: string; error: string }[];
};
