import { Decimal } from "@prisma/client/runtime/library";
import { v4 as uuidv4 } from "uuid";
import { NotFoundError } from "@/middleware/appError.js";
import { serviceMessages } from "@/utils/service-translation-helper.js";
import prisma from "../../../prismaClient.js";
import { Prisma, ReminderType } from "@prisma/client";
import {
  sendPaymentReminderEmail,
  sendConsolidatedReminderEmail,
  isConfigured as isEmailConfigured,
} from "@/services/email/invoiceEmailService.js";
import type {
  ConsolidatedReminderEmailData,
  InvoiceSummaryData,
  StudentInvoiceGroup,
} from "@/templates/email/types.js";
import { getCompanySettings } from "./companySettings.js";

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
 * Default reminder schedule in days after invoice due date (fallback if not configured)
 */
const DEFAULT_REMINDER_SCHEDULE: { type: ReminderType; daysAfterDue: number }[] = [
  { type: "FIRST_REMINDER", daysAfterDue: 7 },
  { type: "SECOND_REMINDER", daysAfterDue: 14 },
  { type: "THIRD_REMINDER", daysAfterDue: 21 },
  { type: "FINAL_NOTICE", daysAfterDue: 30 },
];

/**
 * Get reminder schedule from CompanySettings (or use defaults)
 */
async function getReminderSchedule(): Promise<{
  schedule: { type: ReminderType; daysAfterDue: number }[];
  enabled: boolean;
  restrictBookingOnFinal: boolean;
}> {
  try {
    const settings = await getCompanySettings();

    // Check if reminders are enabled
    const enabled = settings.payment_reminder_enabled ?? true;

    // Use configurable days from settings, fallback to defaults
    const firstDays = settings.payment_reminder_first_days ?? 7;
    const secondDays = settings.payment_reminder_second_days ?? 14;
    const thirdDays = settings.payment_reminder_final_days ?? 21; // Third reminder uses final_days setting
    const finalDays = thirdDays + 9; // Final notice is 9 days after third reminder (default: 21 + 9 = 30)

    const schedule: { type: ReminderType; daysAfterDue: number }[] = [
      { type: "FIRST_REMINDER", daysAfterDue: firstDays },
      { type: "SECOND_REMINDER", daysAfterDue: secondDays },
      { type: "THIRD_REMINDER", daysAfterDue: thirdDays },
      { type: "FINAL_NOTICE", daysAfterDue: finalDays },
    ];

    const restrictBookingOnFinal = settings.payment_reminder_restrict_booking ?? true;

    return { schedule, enabled, restrictBookingOnFinal };
  } catch {
    // If settings can't be read, use defaults
    return {
      schedule: DEFAULT_REMINDER_SCHEDULE,
      enabled: true,
      restrictBookingOnFinal: true,
    };
  }
}

// For backwards compatibility - export the default schedule
const REMINDER_SCHEDULE = DEFAULT_REMINDER_SCHEDULE;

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
  // Get configurable reminder settings
  const { schedule, enabled, restrictBookingOnFinal } = await getReminderSchedule();

  // If reminders are disabled, return empty array
  if (!enabled) {
    return [];
  }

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
      student: {
        include: {
          branch: true,
        },
      },
      benefactor: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },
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
    const nextReminder = schedule.find(
      r => daysPastDue >= r.daysAfterDue && !sentReminderTypes.includes(r.type)
    );

    if (nextReminder) {
      result.push({
        invoice,
        daysPastDue,
        nextReminderType: nextReminder.type,
        // Only restrict booking if setting is enabled and it's the final notice
        shouldRestrictBooking: restrictBookingOnFinal && nextReminder.type === "FINAL_NOTICE",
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
 * Map reminder type to level (1-4)
 */
function reminderTypeToLevel(type: ReminderType): 1 | 2 | 3 | 4 {
  const levels: Record<ReminderType, 1 | 2 | 3 | 4> = {
    FIRST_REMINDER: 1,
    SECOND_REMINDER: 2,
    THIRD_REMINDER: 3,
    FINAL_NOTICE: 4,
  };
  return levels[type];
}

/**
 * Format date for email display (DD.MM.YYYY)
 */
function formatDateForEmail(date: Date): string {
  return date.toLocaleDateString("de-DE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

/**
 * Format currency for email display
 */
function formatCurrencyForEmail(amount: Decimal): string {
  return `${amount.toFixed(2).replace(".", ",")} €`;
}

/**
 * Grouped recipient data for consolidated processing
 */
interface GroupedRecipient {
  recipientType: "student" | "benefactor";
  recipientId: string;
  recipientName: string;
  recipientEmail: string;
  branchName: string;
  invoices: {
    invoice: OverdueInvoiceWithNextReminder;
    studentId?: string;
    studentName?: string;
  }[];
}

/**
 * Process consolidated payment reminders (ONE email per recipient)
 * Groups all overdue invoices by recipient and sends a single email
 */
async function processConsolidatedPaymentRemindersService(
  branchId?: string
): Promise<ConsolidatedReminderProcessResult> {
  const overdueInvoices = await getOverdueInvoicesNeedingRemindersService(branchId);
  const results: ConsolidatedReminderProcessResult = {
    processed: 0,
    recipientsEmailed: 0,
    remindersCreated: 0,
    emailsSent: 0,
    bookingsRestricted: 0,
    errors: [],
  };

  if (overdueInvoices.length === 0) {
    return results;
  }

  // Group invoices by recipient (student or benefactor)
  const recipientGroups = new Map<string, GroupedRecipient>();

  for (const item of overdueInvoices) {
    const { invoice } = item;

    // Determine the recipient (benefactor takes priority if set)
    const isBenefactorInvoice = !!invoice.benefactor_id;
    let recipientKey: string;
    let recipientType: "student" | "benefactor";
    let recipientId: string;
    let recipientName: string;
    let recipientEmail: string;

    if (isBenefactorInvoice) {
      // Use benefactor from included relation (already loaded in getOverdueInvoicesNeedingRemindersService)
      const benefactor = invoice.benefactor;

      if (!benefactor || !benefactor.email) {
        results.errors.push({
          invoiceId: invoice.id,
          error: "Benefactor not found or missing email",
        });
        continue;
      }

      recipientKey = `benefactor:${benefactor.id}`;
      recipientType = "benefactor";
      recipientId = benefactor.id;
      recipientName = benefactor.name;
      recipientEmail = benefactor.email;
    } else {
      // Direct student invoice
      if (!invoice.student || !invoice.student.email) {
        results.errors.push({
          invoiceId: invoice.id,
          error: "Student not found or missing email",
        });
        continue;
      }

      recipientKey = `student:${invoice.student.id}`;
      recipientType = "student";
      recipientId = invoice.student.id;
      recipientName = `${invoice.student.first_name} ${invoice.student.last_name}`.trim();
      recipientEmail = invoice.student.email;
    }

    const branchName = invoice.student?.branch?.name || "Fahrschule";

    // Add to recipient group
    if (!recipientGroups.has(recipientKey)) {
      recipientGroups.set(recipientKey, {
        recipientType,
        recipientId,
        recipientName,
        recipientEmail,
        branchName,
        invoices: [],
      });
    }

    const group = recipientGroups.get(recipientKey)!;
    group.invoices.push({
      invoice: item,
      studentId: invoice.student_id || undefined,
      studentName: invoice.student
        ? `${invoice.student.first_name} ${invoice.student.last_name}`.trim()
        : undefined,
    });
  }

  // Process each recipient group
  for (const [, group] of recipientGroups) {
    try {
      // Calculate totals and determine highest reminder level
      let totalOutstanding = new Decimal(0);
      let highestReminderLevel: 1 | 2 | 3 | 4 = 1;
      const invoiceSummaries: InvoiceSummaryData[] = [];
      const studentGroupsMap = new Map<
        string,
        {
          studentId: string;
          studentName: string;
          invoices: InvoiceSummaryData[];
          subtotal: Decimal;
        }
      >();

      for (const { invoice: item, studentId, studentName } of group.invoices) {
        const {
          invoice,
          daysPastDue,
          nextReminderType,
          shouldRestrictBooking: shouldRestrict,
        } = item;

        totalOutstanding = totalOutstanding.plus(invoice.balance_due);

        const reminderLevel = reminderTypeToLevel(nextReminderType);
        if (reminderLevel > highestReminderLevel) {
          highestReminderLevel = reminderLevel;
        }

        const summary: InvoiceSummaryData = {
          invoiceId: invoice.id,
          invoiceNumber: invoice.invoice_number_formatted || `RE-${invoice.invoice_number}`,
          issueDate: formatDateForEmail(invoice.issue_date),
          dueDate: formatDateForEmail(invoice.due_date),
          balanceDue: formatCurrencyForEmail(invoice.balance_due),
          daysOverdue: daysPastDue,
        };

        invoiceSummaries.push(summary);

        // For benefactor emails, group by student
        if (group.recipientType === "benefactor" && studentId && studentName) {
          if (!studentGroupsMap.has(studentId)) {
            studentGroupsMap.set(studentId, {
              studentId,
              studentName,
              invoices: [],
              subtotal: new Decimal(0),
            });
          }
          const studentGroup = studentGroupsMap.get(studentId)!;
          studentGroup.invoices.push(summary);
          studentGroup.subtotal = studentGroup.subtotal.plus(invoice.balance_due);
        }

        // Create reminder record for each invoice
        await createPaymentReminderService({
          invoice_id: invoice.id,
          student_id: invoice.student_id || undefined,
          benefactor_id: invoice.benefactor_id || undefined,
          reminder_type: nextReminderType,
          sent_to_email: group.recipientEmail,
          email_sent: false, // Will be updated after consolidated email is sent
          booking_restricted: shouldRestrict,
        });

        results.remindersCreated++;

        // Apply booking restriction if needed
        if (shouldRestrict && invoice.student_id) {
          await prisma.student.update({
            where: { id: invoice.student_id },
            data: {
              booking_restricted: true,
              restriction_reason: `Overdue invoice ${invoice.invoice_number_formatted} - Final notice sent`,
            },
          });
          results.bookingsRestricted++;
        }
      }

      // Build student groups for benefactor email
      const studentGroups: StudentInvoiceGroup[] = Array.from(studentGroupsMap.values()).map(
        sg => ({
          studentId: sg.studentId,
          studentName: sg.studentName,
          invoices: sg.invoices,
          subtotal: formatCurrencyForEmail(sg.subtotal),
        })
      );

      // Build consolidated email data
      const emailData: ConsolidatedReminderEmailData = {
        recipientType: group.recipientType,
        recipientName: group.recipientName,
        totalOutstanding: formatCurrencyForEmail(totalOutstanding),
        invoiceCount: group.invoices.length,
        reminderLevel: highestReminderLevel,
        branchName: group.branchName,
        ...(group.recipientType === "student" && { invoices: invoiceSummaries }),
        ...(group.recipientType === "benefactor" && { studentGroups }),
      };

      // Send consolidated email
      if (isEmailConfigured()) {
        try {
          const emailResult = await sendConsolidatedReminderEmail(emailData, group.recipientEmail);

          if (emailResult.success) {
            // Update all reminders for this recipient as email sent
            for (const { invoice: item } of group.invoices) {
              const latestReminder = await prisma.payment_reminders.findFirst({
                where: { invoice_id: item.invoice.id },
                orderBy: { sent_at: "desc" },
              });
              if (latestReminder) {
                await prisma.payment_reminders.update({
                  where: { id: latestReminder.id },
                  data: { email_sent: true, email_error: null },
                });
              }
            }
            results.emailsSent++;
          } else {
            // Update all reminders with email error
            for (const { invoice: item } of group.invoices) {
              const latestReminder = await prisma.payment_reminders.findFirst({
                where: { invoice_id: item.invoice.id },
                orderBy: { sent_at: "desc" },
              });
              if (latestReminder) {
                await prisma.payment_reminders.update({
                  where: { id: latestReminder.id },
                  data: { email_sent: false, email_error: emailResult.error || "Unknown error" },
                });
              }
            }
          }
        } catch (emailError) {
          const errorMessage =
            emailError instanceof Error ? emailError.message : "Email sending failed";
          console.error(
            `Failed to send consolidated reminder email to ${group.recipientEmail}:`,
            errorMessage
          );
        }
      }

      results.recipientsEmailed++;
      results.processed += group.invoices.length;
    } catch (error) {
      results.errors.push({
        invoiceId: group.invoices[0]?.invoice.invoice.id || "unknown",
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
  processConsolidatedPaymentRemindersService,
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

type StudentWithBranch = Awaited<ReturnType<typeof prisma.student.findFirst>> & {
  branch: Awaited<ReturnType<typeof prisma.branch.findFirst>> | null;
};

type BenefactorSelect = {
  id: string;
  name: string;
  email: string | null;
} | null;

type InvoiceWithReminders = Awaited<ReturnType<typeof prisma.trainingInvoice.findFirst>> & {
  student: StudentWithBranch | null;
  benefactor: BenefactorSelect;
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

export type ConsolidatedReminderProcessResult = {
  processed: number;
  recipientsEmailed: number;
  remindersCreated: number;
  emailsSent: number;
  bookingsRestricted: number;
  errors: { invoiceId: string; error: string }[];
};
